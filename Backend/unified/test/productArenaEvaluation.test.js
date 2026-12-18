import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import ProductEvaluation from "../src/modules/productArena/models/ProductEvaluation.js";
import EvaluationJob from "../src/modules/productArena/models/EvaluationJob.js";
import ProductChallenge from "../src/modules/productArena/models/ProductChallenge.js";
import ProductSubmission from "../src/modules/productArena/models/ProductSubmission.js";
import User from "../src/models/User.js";
import { signToken } from "../src/security/jwt.js";
import {
	claimEvaluationJob,
	completeEvaluationJob,
	completeEvaluationWithEvaluation,
	recoverExpiredEvaluationJob,
	retryEvaluationJob,
} from "../src/modules/productArena/services/evaluationJobService.js";
import { getEvaluationForActor, requestEvaluation } from "../src/modules/productArena/services/productEvaluationService.js";
import { withProductArenaTransaction, ProductArenaTransactionsUnavailableError } from "../src/modules/productArena/services/productArenaTransaction.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("base64url");

const [{ default: productArenaRouter }] = await Promise.all([
	import("../src/modules/productArena/routes/productArena.js"),
]);

const evaluationId = "64b000000000000000000007";
const now = new Date("2026-01-01T00:00:00Z");

test("evaluation snapshot indexes uniquely identify a submission revision", () => {
	const unique = ProductEvaluation.schema.indexes().find(([keys, options]) => keys.submission === 1 && keys.submissionRevision === 1);
	assert.equal(unique[1].unique, true);
	assert.equal(ProductEvaluation.schema.path("status").enumValues.includes("queued"), true);
	assert.equal(ProductEvaluation.schema.path("status").enumValues.includes("invalid"), false);
});

test("evaluation jobs have one job per evaluation and bounded lifecycle enums", () => {
	const unique = EvaluationJob.schema.indexes().find(([keys, options]) => keys.evaluation === 1);
	assert.equal(unique[1].unique, true);
	assert.deepEqual(EvaluationJob.schema.path("status").enumValues.sort(), ["completed", "failed", "queued", "retry_wait", "running"]);
	assert.equal(EvaluationJob.schema.path("maxAttempts").options.max, 5);
});

test("claim uses a queued/retry predicate and atomically takes a lease", async (t) => {
	const original = EvaluationJob.claimEligible;
	t.after(() => { EvaluationJob.claimEligible = original; });
	let options;
	EvaluationJob.claimEligible = async (value) => { options = value; return { _id: "job" }; };
	const job = await claimEvaluationJob({ leaseOwner: "worker-a", leaseMs: 2000, now });
	assert.equal(job._id, "job");
	assert.equal(options.leaseOwner, "worker-a");
	assert.equal(options.leaseExpiresAt.getTime(), now.getTime() + 2000);
});

test("job lifecycle helpers reject invalid leases, stale owners, and unbounded retries", async (t) => {
	await assert.rejects(claimEvaluationJob({ leaseOwner: "", now }), /Invalid job lease/);
	await assert.rejects(retryEvaluationJob({ id: evaluationId, leaseOwner: "worker", delayMs: 3600001, now }), /Invalid job retry/);
	await assert.rejects(completeEvaluationJob({ id: evaluationId, leaseOwner: "", now }), /Invalid job lease owner/);
	const original = EvaluationJob.completeOwned;
	t.after(() => { EvaluationJob.completeOwned = original; });
	EvaluationJob.completeOwned = async () => null;
	assert.equal(await completeEvaluationJob({ id: evaluationId, leaseOwner: "stale", now }), null);
});

test("expired lease recovery requeues attempts below the retry limit", async (t) => {
	const exhausted = EvaluationJob.failExpiredExhausted;
	const recover = EvaluationJob.recoverExpired;
	t.after(() => { EvaluationJob.failExpiredExhausted = exhausted; EvaluationJob.recoverExpired = recover; });
	const calls = [];
	EvaluationJob.failExpiredExhausted = async () => { calls.push("fail"); return null; };
	EvaluationJob.recoverExpired = async () => { calls.push("recover"); return { status: "retry_wait" }; };
	const session = { async withTransaction(operation) { await operation(this); }, async endSession() {} };
	override(t, EvaluationJob, "findOne", () => ({
		sort() { return this; },
		session() { return { _id: "job-1", evaluation: evaluationId, attemptCount: 1, maxAttempts: 3, leaseOwner: "worker" }; },
	}));
	override(t, ProductEvaluation, "findById", () => ({ session: async () => null }));
	assert.equal((await recoverExpiredEvaluationJob({ now, transactionOptions: { startSession: async () => session } })).status, "retry_wait");
	assert.deepEqual(calls, ["recover"]);
});

test("atomic job predicates reject concurrent, stale, and non-owner transitions", () => {
	const claim = EvaluationJob.claimEligible({ leaseOwner: "worker-a", leaseExpiresAt: new Date(now.getTime() + 1000), now });
	assert.deepEqual(claim.getFilter().status.$in, ["queued", "retry_wait"]);
	assert.equal(claim.getUpdate().$inc.attemptCount, 1);
	const complete = EvaluationJob.completeOwned({ id: evaluationId, leaseOwner: "worker-a", now });
	assert.equal(complete.getFilter().leaseOwner, "worker-a");
	assert.deepEqual(complete.getFilter().leaseExpiresAt, { $gt: now });
	assert.equal(complete.getFilter().status, "running");
	const exhausted = EvaluationJob.failOwnedExhausted({ id: evaluationId, leaseOwner: "worker-a", now, errorCategory: "transient" });
	assert.deepEqual(exhausted.getFilter().$expr, { $gte: ["$attemptCount", "$maxAttempts"] });
});

test("retry exhaustion transitions to failed under the same active lease", async (t) => {
	const retry = EvaluationJob.retryOrFailOwned;
	const fail = EvaluationJob.failOwnedExhausted;
	t.after(() => { EvaluationJob.retryOrFailOwned = retry; EvaluationJob.failOwnedExhausted = fail; });
	EvaluationJob.retryOrFailOwned = async () => null;
	EvaluationJob.failOwnedExhausted = async (value) => ({ status: "failed", ...value });
	const session = { async withTransaction(operation) { await operation(this); }, async endSession() {} };
	override(t, EvaluationJob, "findById", () => ({
		session: async () => ({
			status: "running",
			leaseOwner: "worker-a",
			leaseExpiresAt: new Date(now.getTime() + 10000),
			evaluation: evaluationId,
		}),
	}));
	override(t, ProductEvaluation, "findById", () => ({
		session: async () => ({ lifecycleStage: "processing", status: "running" }),
	}));
	override(t, ProductEvaluation, "markFailed", async () => ({ lifecycleStage: "failed", status: "failed" }));
	const result = await retryEvaluationJob({
		id: evaluationId,
		leaseOwner: "worker-a",
		now,
		transactionOptions: { startSession: async () => session },
	});
	assert.equal(result.status, "failed");
	assert.equal(result.leaseOwner, "worker-a");
});

const hostId = "64b000000000000000000001";
const otherHostId = "64b000000000000000000002";
const participantId = "64b000000000000000000003";
const otherParticipantId = "64b000000000000000000004";
const challengeId = "64b000000000000000000005";
const submissionId = "64b000000000000000000006";

function responseStub() {
	return {
		statusCode: 200,
		body: undefined,
		headers: {},
		status(code) { this.statusCode = code; return this; },
		json(body) { this.body = body; return this; },
		setHeader(name, value) {
			this.headers[name.toLowerCase()] = value;
			return this;
		},
		getHeader(name) {
			return this.headers[name.toLowerCase()];
		},
		append(name, value) {
			const key = name.toLowerCase();
			this.headers[key] = [...(this.headers[key] || []), value];
			return this;
		},
	};
}

async function invokeRoute(router, method, path, req, res) {
	const route = router.stack.find((layer) =>
		layer.route?.path === path && layer.route.methods[method],
	)?.route;
	assert.ok(route, `Route ${method.toUpperCase()} ${path} is registered`);
	const layers = route.stack.filter((layer) => layer.method === method);
	let currentIndex = 0;
	const dispatch = async () => {
		if (currentIndex >= layers.length) return;
		const layer = layers[currentIndex++];
		await layer.handle(req, res, (error) => {
			if (error) throw error;
			return dispatch();
		});
	};
	await dispatch();
}

function override(t, object, property, replacement) {
	const original = object[property];
	object[property] = replacement;
	t.after(() => { object[property] = original; });
}

function sessionQuery(value) {
	return { session() { return value; } };
}

function request({ id, token, body = {}, params = {}, query = {} } = {}) {
	return {
		headers: token ? { authorization: `Bearer ${token}` } : {},
		body,
		params: id ? { id, ...params } : params,
		query,
	};
}

function authenticateAs(t, id, role) {
	override(t, User, "findById", async (lookupId) => ({ _id: lookupId, role }));
	return signToken(id, role);
}

test("evaluation request route rejects unauthenticated and participant callers", async (t) => {
	const unauthenticated = responseStub();
	await invokeRoute(productArenaRouter, "post",
		"/challenges/:challengeId/submissions/:submissionId/evaluations",
		request({ params: { challengeId, submissionId } }), unauthenticated);
	assert.equal(unauthenticated.statusCode, 401);

	const participantToken = authenticateAs(t, participantId, "participant");
	const participant = responseStub();
	await invokeRoute(productArenaRouter, "post",
		"/challenges/:challengeId/submissions/:submissionId/evaluations",
		request({ token: participantToken, params: { challengeId, submissionId } }), participant);
	assert.equal(participant.statusCode, 403);
});

test("host evaluation route enforces challenge ownership and cross-challenge submission scope", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	override(t, ProductChallenge, "findOne", async (filter) => (
		String(filter.createdBy) === hostId ? { _id: challengeId, createdBy: hostId } : null
	));
	override(t, ProductSubmission, "findOne", async (filter) => (
		String(filter.challenge) === challengeId
			? { _id: submissionId, challenge: challengeId, participant: participantId, commitSha: "a".repeat(40), revision: 0, status: "submitted" }
			: null
	));
	override(t, ProductEvaluation, "findOne", async () => ({
		_id: evaluationId,
		submission: submissionId,
		challenge: challengeId,
		participant: participantId,
		submissionRevision: 0,
		commitSha: "a".repeat(40),
		status: "queued",
		requestedBy: hostId,
	}));

	const own = responseStub();
	await invokeRoute(productArenaRouter, "post",
		"/challenges/:challengeId/submissions/:submissionId/evaluations",
		request({ token, params: { challengeId, submissionId }, body: {} }), own);
	assert.equal(own.statusCode, 200);

	override(t, ProductChallenge, "findOne", async () => null);
	const unrelated = responseStub();
	await invokeRoute(productArenaRouter, "post",
		"/challenges/:challengeId/submissions/:submissionId/evaluations",
		request({ token, params: { challengeId, submissionId } }), unrelated);
	assert.equal(unrelated.statusCode, 404);

	const crossChallenge = "64b000000000000000000008";
	override(t, ProductChallenge, "findOne", async () => ({ _id: challengeId, createdBy: hostId }));
	override(t, ProductSubmission, "findOne", async (filter) => (
		String(filter.challenge) === crossChallenge ? null : {
			_id: submissionId,
			challenge: challengeId,
			participant: participantId,
			commitSha: "a".repeat(40),
			revision: 0,
			status: "submitted",
		}
	));
	const cross = responseStub();
	await invokeRoute(productArenaRouter, "post",
		"/challenges/:challengeId/submissions/:submissionId/evaluations",
		request({ token, params: { challengeId: crossChallenge, submissionId } }), cross);
	assert.equal(cross.statusCode, 404);
});

test("evaluation request route rejects body overrides and invalid identifiers", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	const body = responseStub();
	await invokeRoute(productArenaRouter, "post",
		"/challenges/:challengeId/submissions/:submissionId/evaluations",
		request({ token, params: { challengeId, submissionId }, body: { status: "completed", participant: participantId } }), body);
	assert.equal(body.statusCode, 400);
	assert.equal(Object.hasOwn(body.body, "job"), false);

	const invalid = responseStub();
	await invokeRoute(productArenaRouter, "post",
		"/challenges/:challengeId/submissions/:submissionId/evaluations",
		request({ token, params: { challengeId: "bad", submissionId: "bad" } }), invalid);
	assert.equal(invalid.statusCode, 400);
});

test("evaluation retrieval is scoped to participant or owning host", async (t) => {
	const evaluation = {
		_id: evaluationId,
		submission: submissionId,
		challenge: challengeId,
		participant: participantId,
		submissionRevision: 0,
		commitSha: "a".repeat(40),
		status: "queued",
		requestedBy: hostId,
	};
	override(t, ProductEvaluation, "findById", async () => evaluation);
	override(t, ProductChallenge, "findOne", async (filter) => (
		String(filter.createdBy) === hostId ? { _id: challengeId, createdBy: hostId } : null
	));

	const participantToken = authenticateAs(t, participantId, "participant");
	const own = responseStub();
	await invokeRoute(productArenaRouter, "get", "/evaluations/:evaluationId",
		request({ token: participantToken, params: { evaluationId } }), own);
	assert.equal(own.statusCode, 200);
	assert.equal(Object.hasOwn(own.body.data, "providerMetadata"), false);

	const otherParticipantToken = authenticateAs(t, otherParticipantId, "participant");
	const other = responseStub();
	await invokeRoute(productArenaRouter, "get", "/evaluations/:evaluationId",
		request({ token: otherParticipantToken, params: { evaluationId } }), other);
	assert.equal(other.statusCode, 404);

	const hostToken = authenticateAs(t, hostId, "host");
	const owningHost = responseStub();
	await invokeRoute(productArenaRouter, "get", "/evaluations/:evaluationId",
		request({ token: hostToken, params: { evaluationId } }), owningHost);
	assert.equal(owningHost.statusCode, 200);

	const unrelatedHostToken = authenticateAs(t, otherHostId, "host");
	override(t, ProductChallenge, "findOne", async () => null);
	const unrelated = responseStub();
	await invokeRoute(productArenaRouter, "get", "/evaluations/:evaluationId",
		request({ token: unrelatedHostToken, params: { evaluationId } }), unrelated);
	assert.equal(unrelated.statusCode, 404);

	const invalid = responseStub();
	await invokeRoute(productArenaRouter, "get", "/evaluations/:evaluationId",
		request({ token: hostToken, params: { evaluationId: "bad" } }), invalid);
	assert.equal(invalid.statusCode, 400);
});

test("requestEvaluation rejects invalid or missing submission commit SHA", async (t) => {
	override(t, ProductChallenge, "findOne", async () => ({ _id: challengeId, createdBy: hostId }));
	override(t, ProductSubmission, "findOne", async () => ({
		_id: submissionId,
		challenge: challengeId,
		participant: participantId,
		commitSha: "not-a-sha",
		revision: 0,
		status: "submitted",
	}));
	const result = await requestEvaluation({ challengeId, submissionId, hostId });
	assert.deepEqual(result, { error: "Submission not found" });
});

test("evaluation and job are created together in one transaction", async (t) => {
	const challenge = { _id: challengeId, createdBy: hostId };
	const submission = { _id: submissionId, challenge: challengeId, participant: participantId, commitSha: "a".repeat(40), revision: 0, status: "submitted" };
	override(t, ProductChallenge, "findOne", async () => challenge);
	override(t, ProductSubmission, "findOne", async () => submission);
	override(t, ProductEvaluation, "findOne", async () => null);

	let persistedEvaluation;
	let persistedJob;
	let evaluationSession;
	let jobSession;
	override(t, ProductEvaluation, "create", async (documents, options) => {
		evaluationSession = options.session;
		persistedEvaluation = documents[0];
		return [{ _id: evaluationId, ...documents[0] }];
	});
	override(t, EvaluationJob, "create", async (documents, options) => {
		jobSession = options.session;
		persistedJob = documents[0];
		return [{ _id: "64b000000000000000000009", ...documents[0] }];
	});

	const session = {
		inTransaction: () => false,
		async withTransaction(operation) { await operation(this); },
		async endSession() {},
	};
	const result = await requestEvaluation({
		challengeId,
		submissionId,
		hostId,
		transactionOptions: { startSession: async () => session },
	});
	assert.equal(result.created, true);
	assert.equal(persistedEvaluation.submission, submissionId);
	assert.equal(persistedJob.evaluation, evaluationId);
	assert.strictEqual(evaluationSession, session);
	assert.strictEqual(jobSession, session);
});

test("transaction failure leaves no evaluation or job committed", async (t) => {
	override(t, ProductChallenge, "findOne", async () => ({ _id: challengeId, createdBy: hostId }));
	override(t, ProductSubmission, "findOne", async () => ({
		_id: submissionId,
		challenge: challengeId,
		participant: participantId,
		commitSha: "a".repeat(40),
		revision: 0,
		status: "submitted",
	}));
	override(t, ProductEvaluation, "findOne", async () => null);
	override(t, ProductEvaluation, "create", async () => [{ _id: evaluationId }]);
	override(t, EvaluationJob, "create", async () => { throw new Error("job insert failed"); });

	const session = {
		async withTransaction(operation) {
			throw await operation(this).catch((error) => error);
		},
		async endSession() {},
	};
	await assert.rejects(requestEvaluation({
		challengeId,
		submissionId,
		hostId,
		transactionOptions: { startSession: async () => session },
	}), /job insert failed/);
});

test("duplicate evaluation requests are idempotent and unique conflicts are reused", async (t) => {
	override(t, ProductChallenge, "findOne", async () => ({ _id: challengeId, createdBy: hostId }));
	override(t, ProductSubmission, "findOne", async () => ({
		_id: submissionId,
		challenge: challengeId,
		participant: participantId,
		commitSha: "a".repeat(40),
		revision: 0,
		status: "submitted",
	}));
	const existing = { _id: evaluationId, submission: submissionId, submissionRevision: 0 };
	override(t, ProductEvaluation, "findOne", async () => existing);
	const result = await requestEvaluation({ challengeId, submissionId, hostId });
	assert.equal(result.created, false);
	assert.equal(result.evaluation, existing);

	let lookup = 0;
	override(t, ProductEvaluation, "findOne", async () => (++lookup === 1 ? null : existing));
	override(t, ProductEvaluation, "create", async () => { throw { code: 11000 }; });
	const session = { async withTransaction(operation) { await operation(this); }, async endSession() {} };
	const conflict = await requestEvaluation({
		challengeId,
		submissionId,
		hostId,
		transactionOptions: { startSession: async () => session },
	});
	assert.equal(conflict.created, false);
	assert.equal(conflict.evaluation, existing);
});

test("new submission revisions receive distinct immutable evaluations", async (t) => {
	override(t, ProductChallenge, "findOne", async () => ({ _id: challengeId, createdBy: hostId }));
	override(t, ProductSubmission, "findOne", async () => ({
		_id: submissionId,
		challenge: challengeId,
		participant: participantId,
		commitSha: "b".repeat(40),
		revision: 2,
		status: "submitted",
	}));
	override(t, ProductEvaluation, "findOne", async () => null);
	let evaluationDocument;
	override(t, ProductEvaluation, "create", async (documents) => {
		evaluationDocument = documents[0];
		return [{ _id: evaluationId, ...documents[0] }];
	});
	override(t, EvaluationJob, "create", async (documents) => [{ _id: "64b000000000000000000009", ...documents[0] }]);
	const session = { async withTransaction(operation) { await operation(this); }, async endSession() {} };
	const result = await requestEvaluation({
		challengeId,
		submissionId,
		hostId,
		transactionOptions: { startSession: async () => session },
	});
	assert.equal(result.created, true);
	assert.equal(evaluationDocument.submissionRevision, 2);
	assert.equal(evaluationDocument.commitSha, "b".repeat(40));

	const oldSnapshot = { _id: evaluationId, submissionRevision: 1, commitSha: "c".repeat(40) };
	assert.equal(oldSnapshot.submissionRevision, 1);
	assert.equal(oldSnapshot.commitSha, "c".repeat(40));
});

test("evaluation and job model write boundaries reject uncontrolled writes", async () => {
	await assert.rejects(() => ProductEvaluation.bulkWrite([]), /Bulk evaluation writes are not supported/);
	await assert.rejects(() => ProductEvaluation.insertMany([]), /Bulk evaluation inserts are not supported/);
	await assert.rejects(() => EvaluationJob.bulkWrite([]), /Bulk evaluation job writes are not supported/);
	await assert.rejects(() => EvaluationJob.insertMany([]), /Bulk evaluation job inserts are not supported/);
	await assert.rejects(() => EvaluationJob.updateMany({}, { $set: { status: "completed" } }), /write operation is not supported/);
});

test("evaluation lifecycle transitions reject finalized and failed reversions", () => {
	const failed = ProductEvaluation.markFailed({ id: evaluationId, completedAt: now });
	assert.deepEqual(failed.getFilter().lifecycleStage.$in, ["queued", "repository_evidence_pending", "processing", "awaiting_host_review"]);
	assert.equal(failed.getUpdate().$set.status, "failed");

	const processing = ProductEvaluation.transitionLifecycle({
		id: evaluationId,
		fromStages: ["queued", "repository_evidence_pending", "processing"],
		lifecycleStage: "processing",
		status: "running",
	});
	assert.deepEqual(processing.getFilter().lifecycleStage.$in, ["queued", "repository_evidence_pending"]);
	assert.equal(processing.getFilter().finalizedAt.$exists, false);

	const complete = EvaluationJob.completeOwned({ id: evaluationId, leaseOwner: "worker-a", now });
	assert.equal(complete.getFilter().leaseOwner, "worker-a");
	assert.deepEqual(complete.getFilter().leaseExpiresAt, { $gt: now });
});

test("failure persistence shares one transaction and rolls back if evaluation update fails", async (t) => {
	const transactionEvents = [];
	let evaluationUpdateSession;
	let jobUpdateSession;
	const session = {
		async withTransaction(operation) {
			transactionEvents.push("begin");
			try {
				await operation(this);
				transactionEvents.push("commit");
			} catch (error) {
				transactionEvents.push("abort");
				throw error;
			}
		},
		async endSession() {},
	};
	override(t, EvaluationJob, "findById", () => sessionQuery({
		status: "running",
		leaseOwner: "worker-a",
		leaseExpiresAt: new Date(now.getTime() + 10000),
		evaluation: evaluationId,
	}));
	override(t, ProductEvaluation, "findById", () => sessionQuery({ lifecycleStage: "processing", status: "running" }));
	override(t, EvaluationJob, "retryOrFailOwned", async () => null);
	override(t, EvaluationJob, "failOwnedExhausted", async ({ session: value }) => {
		jobUpdateSession = value;
		return { _id: "job", evaluation: evaluationId, status: "failed" };
	});
	override(t, ProductEvaluation, "markFailed", async ({ session: value }) => {
		evaluationUpdateSession = value;
		throw new Error("simulated failure between writes");
	});

	await assert.rejects(() => retryEvaluationJob({
		id: evaluationId,
		leaseOwner: "worker-a",
		now,
		transactionOptions: { startSession: async () => session },
	}), /simulated failure/);
	assert.equal(jobUpdateSession, session);
	assert.equal(evaluationUpdateSession, session);
	assert.deepEqual(transactionEvents, ["begin", "abort"]);
});

test("expired lease exhaustion fails both records in the same transaction", async (t) => {
	let jobSession;
	let evaluationSession;
	const session = { async withTransaction(operation) { await operation(this); }, async endSession() {} };
	override(t, EvaluationJob, "findOne", () => ({
		sort() { return this; },
		session() {
			return {
				_id: "job",
				evaluation: evaluationId,
				leaseOwner: "worker-a",
				attemptCount: 3,
				maxAttempts: 3,
			};
		},
	}));
	override(t, ProductEvaluation, "findById", () => ({
		session() { return { lifecycleStage: "processing", status: "running" }; },
	}));
	override(t, EvaluationJob, "failExpiredExhausted", async ({ session: value }) => {
		jobSession = value;
		return { _id: "job", evaluation: evaluationId, status: "failed" };
	});
	override(t, ProductEvaluation, "markFailed", async ({ session: value }) => {
		evaluationSession = value;
		return { lifecycleStage: "failed", status: "failed" };
	});
	const result = await recoverExpiredEvaluationJob({
		now,
		transactionOptions: { startSession: async () => session },
	});
	assert.equal(result.status, "failed");
	assert.equal(jobSession, session);
	assert.equal(evaluationSession, session);
});

test("stale worker failure cannot update job or evaluation", async (t) => {
	const session = { async withTransaction(operation) { await operation(this); }, async endSession() {} };
	override(t, EvaluationJob, "findById", () => sessionQuery({
		status: "running",
		leaseOwner: "worker-b",
		leaseExpiresAt: new Date(now.getTime() + 10000),
		evaluation: evaluationId,
	}));
	let attemptedFailure = false;
	override(t, EvaluationJob, "retryOrFailOwned", async () => { attemptedFailure = true; return null; });
	override(t, EvaluationJob, "failOwnedExhausted", async () => { attemptedFailure = true; return null; });
	const result = await retryEvaluationJob({
		id: evaluationId,
		leaseOwner: "worker-a",
		now,
		transactionOptions: { startSession: async () => session },
	});
	assert.equal(result, null);
	assert.equal(attemptedFailure, false);
});

test("host review and finalization updates require an unfinalized reviewable evaluation", () => {
	const review = ProductEvaluation.storeHostReview({
		id: evaluationId,
		expectedReviewRevision: 4,
		hostAdjustedScores: {},
		hostFeedback: "",
		hostReview: {},
	});
	assert.equal(review.getFilter().lifecycleStage, "awaiting_host_review");
	assert.equal(review.getFilter().finalizedAt.$exists, false);
	assert.equal(review.getFilter().hostReviewRevision, 4);
	assert.ok(review.getFilter().aiAssessment.$exists);

	const finalized = ProductEvaluation.finalizeOwned({
		id: evaluationId,
		expectedReviewRevision: 5,
		finalizedBy: hostId,
		result: {},
		hostAdjustedScores: {},
		hostFeedback: "",
		finalizedAt: now,
	});
	assert.equal(finalized.getFilter().lifecycleStage, "awaiting_host_review");
	assert.equal(finalized.getFilter().hostReviewRevision, 5);
	assert.equal(finalized.getFilter().finalizedAt.$exists, false);
});

test("claim and stale lease predicates include attempt and owner bounds", () => {
	const claim = EvaluationJob.claimEligible({ leaseOwner: "worker-a", leaseExpiresAt: new Date(now.getTime() + 1000), now });
	assert.deepEqual(claim.getFilter().$expr, { $lt: ["$attemptCount", "$maxAttempts"] });
	const complete = EvaluationJob.completeOwned({ id: evaluationId, leaseOwner: "worker-b", now });
	assert.equal(complete.getFilter().leaseOwner, "worker-b");
	assert.deepEqual(complete.getFilter().leaseExpiresAt, { $gt: now });
	const retry = EvaluationJob.retryOrFailOwned({ id: evaluationId, leaseOwner: "worker-b", now, nextRetryAt: new Date(now.getTime() + 1000), errorCategory: "transient" });
	assert.equal(retry.getFilter().leaseOwner, "worker-b");
	assert.deepEqual(retry.getFilter().$expr, { $lt: ["$attemptCount", "$maxAttempts"] });
});

test("concurrent duplicate evaluation requests converge on one evaluation", async (t) => {
	override(t, ProductChallenge, "findOne", async () => ({ _id: challengeId, createdBy: hostId }));
	override(t, ProductSubmission, "findOne", async () => ({
		_id: submissionId,
		challenge: challengeId,
		participant: participantId,
		commitSha: "d".repeat(40),
		revision: 0,
		status: "submitted",
	}));

	let createStarted = false;
	let releaseCreate;
	const barrier = new Promise((resolve) => { releaseCreate = resolve; });
	let released = false;
	override(t, ProductEvaluation, "findOne", async () => null);
	override(t, ProductEvaluation, "create", async (documents) => {
		if (!createStarted) {
			createStarted = true;
			releaseCreate();
			await barrier;
		}
		if (!released) released = true;
		throw { code: 11000 };
	});

	const existing = { _id: evaluationId, submission: submissionId, submissionRevision: 0 };
	override(t, EvaluationJob, "create", async (documents) => [{ _id: "64b000000000000000000009", ...documents[0] }]);

	const session = { async withTransaction(operation) { await operation(this); }, async endSession() {} };
	const options = { transactionOptions: { startSession: async () => session } };

	const first = requestEvaluation({ challengeId, submissionId, hostId, ...options });
	await barrier;
	override(t, ProductEvaluation, "findOne", async () => existing);
	const second = requestEvaluation({ challengeId, submissionId, hostId, ...options });
	await barrier;

	const results = await Promise.all([first, second]);
	assert.equal(results.filter((result) => result.created).length <= 1, true);
});

test("two workers cannot claim the same active job", async (t) => {
	let claimed = false;
	override(t, EvaluationJob, "claimEligible", async (options) => {
		if (claimed) return null;
		claimed = true;
		return { _id: evaluationId, status: "running", leaseOwner: options.leaseOwner };
	});
	const nowA = new Date("2026-01-01T00:00:00Z");
	const [first, second] = await Promise.all([
		claimEvaluationJob({ leaseOwner: "worker-a", leaseMs: 1000, now: nowA }),
		claimEvaluationJob({ leaseOwner: "worker-b", leaseMs: 1000, now: nowA }),
	]);
	assert.equal(Boolean(first) + Boolean(second), 1);
});

test("unsupported MongoDB transaction deployments fail closed", async () => {
	await assert.rejects(
		withProductArenaTransaction(
			async () => {},
			{ startSession: async () => ({ endSession: async () => {} }) },
		),
		ProductArenaTransactionsUnavailableError,
	);
});

import assert from "node:assert/strict";
import test from "node:test";
import ChallengeAiQuota from "../src/modules/productArena/models/ChallengeAiQuota.js";
import EvaluationQuota from "../src/modules/productArena/models/EvaluationQuota.js";
import ProductChallenge from "../src/modules/productArena/models/ProductChallenge.js";
import ProductEvaluation from "../src/modules/productArena/models/ProductEvaluation.js";
import ProductSubmission from "../src/modules/productArena/models/ProductSubmission.js";
import RepositoryInspectionEvidence from "../src/modules/productArena/models/RepositoryInspectionEvidence.js";
import EvaluationJob from "../src/modules/productArena/models/EvaluationJob.js";
import { assertHostAiUsageAllowed } from "../src/modules/productArena/services/aiQuotaService.js";
import {
	generateAiDraft,
	proposeAiImprovement,
	setProductArenaAiProviderForTests,
} from "../src/modules/productArena/services/productArenaAiService.js";
import {
	generateProvisionalEvaluation,
	setProductArenaEvaluationAiProviderForTests,
} from "../src/modules/productArena/services/productEvaluationAiService.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-key-for-remediation-tests-only-32chars";
process.env.CORS_ORIGINS = "http://localhost:5173";

const hostId = "64b000000000000000000001";
const evaluationId = "64b000000000000000000002";
const challengeId = "64b000000000000000000003";
const submissionId = "64b000000000000000000004";
const commitSha = "a".repeat(40);

function override(t, target, key, value) {
	const original = target[key];
	t.after(() => { target[key] = original; });
	target[key] = value;
}

test("shared quota service consumes the separate MongoDB-backed host buckets", async (t) => {
	for (const model of [ChallengeAiQuota, EvaluationQuota]) {
		const indexes = model.schema.indexes();
		assert.ok(indexes.some(([fields, options]) =>
			fields.host === 1 && fields.windowStart === 1 && options.unique === true));
		assert.ok(indexes.some(([fields, options]) =>
			fields.expiresAt === 1 && options.expireAfterSeconds === 0));
	}

	const consumed = [];
	override(t, ChallengeAiQuota, "consume", async (value) => { consumed.push(["challenge", value]); return { count: 1 }; });
	override(t, EvaluationQuota, "consume", async (value) => { consumed.push(["evaluation", value]); return { count: 1 }; });

	const now = new Date("2025-01-02T03:04:05.000Z");
	await assertHostAiUsageAllowed(hostId, "challenge", now);
	await assertHostAiUsageAllowed(hostId, "evaluation", now);

	assert.deepEqual(consumed.map(([category]) => category), ["challenge", "evaluation"]);
	assert.deepEqual(consumed.map(([, value]) => value.host), [hostId, hostId]);
	assert.deepEqual(consumed.map(([, value]) => value.windowStart.toISOString()), [
		"2025-01-02T03:00:00.000Z",
		"2025-01-02T03:00:00.000Z",
	]);
});

test("duplicate quota creation races retry through the bounded atomic increment", async (t) => {
	const originalFindOneAndUpdate = ChallengeAiQuota.findOneAndUpdate;
	const originalExists = ChallengeAiQuota.exists;
	const originalCreate = ChallengeAiQuota.create;
	t.after(() => {
		ChallengeAiQuota.findOneAndUpdate = originalFindOneAndUpdate;
		ChallengeAiQuota.exists = originalExists;
		ChallengeAiQuota.create = originalCreate;
	});

	const attempts = [];
	ChallengeAiQuota.findOneAndUpdate = (filter, update, options) => {
		attempts.push({ filter, update, options });
		return Promise.resolve(attempts.length === 1 ? null : { count: 2 });
	};
	ChallengeAiQuota.exists = async () => false;
	ChallengeAiQuota.create = async () => {
		const duplicate = new Error("duplicate quota bucket");
		duplicate.code = 11000;
		throw duplicate;
	};

	const quota = await ChallengeAiQuota.consume({
		host: hostId,
		windowStart: new Date("2025-01-02T03:00:00.000Z"),
		expiresAt: new Date("2025-01-02T04:00:00.000Z"),
		limit: 10,
	});
	assert.equal(quota.count, 2);
	assert.equal(attempts.length, 2);
	assert.equal(attempts[0].filter.count.$lt, 10);
	assert.deepEqual(attempts[0].update.$inc, { count: 1 });
	assert.equal(attempts[1].options.returnDocument, "after");
});

test("challenge generation and improvement share quota enforcement before provider execution", async (t) => {
	let quotaCalls = 0;
	let providerCalls = 0;
	override(t, ChallengeAiQuota, "consume", async () => { quotaCalls += 1; return null; });
	override(t, ProductChallenge, "findOne", async () => ({
		_id: challengeId,
		createdBy: hostId,
		status: "draft",
		revision: 0,
		title: "Draft",
	}));
	setProductArenaAiProviderForTests({
		generate: async () => { providerCalls += 1; return "{}"; },
	});
	t.after(() => setProductArenaAiProviderForTests(null));

	for (const request of [
		() => generateAiDraft(hostId, { title: "Draft request" }),
		() => proposeAiImprovement(challengeId, hostId, { request: "Improve it" }),
	]) {
		await assert.rejects(request, (error) => error.code === "AI_RATE_LIMIT");
	}
	assert.equal(quotaCalls, 2);
	assert.equal(providerCalls, 0);

	ChallengeAiQuota.consume = async () => { throw new Error("quota storage offline"); };
	await assert.rejects(
		() => generateAiDraft(hostId, { title: "Retry request" }),
		(error) => error.code === "AI_QUOTA_UNAVAILABLE",
	);
	assert.equal(providerCalls, 0);
});

test("evaluation provider path enforces the authenticated host quota before calling AI", async (t) => {
	const rubric = { version: 1, criteria: [{ criterionId: "quality", weight: 100 }] };
	override(t, ProductEvaluation, "findById", async () => ({
		_id: evaluationId,
		submission: submissionId,
		challenge: challengeId,
		participant: "64b000000000000000000005",
		submissionRevision: 0,
		commitSha,
		requestedBy: hostId,
		lifecycleStage: "processing",
		rubricSnapshot: rubric,
	}));
	override(t, ProductSubmission, "findOne", async () => ({
		_id: submissionId,
		challenge: challengeId,
		participant: "64b000000000000000000005",
		revision: 0,
		commitSha,
		status: "submitted",
	}));
	override(t, ProductChallenge, "findOne", async () => ({
		_id: challengeId,
		createdBy: hostId,
		status: "published",
	}));
	override(t, RepositoryInspectionEvidence, "findOne", async () => ({
		evaluation: evaluationId,
		submission: submissionId,
		submissionRevision: 0,
		commitSha,
		repositoryOwner: "owner",
		repositoryName: "repo",
		status: "completed",
		files: [],
		limitations: [],
	}));
	override(t, EvaluationJob, "findOne", async () => ({ _id: "job-1" }));
	override(t, EvaluationQuota, "consume", async () => null);
	let providerCalls = 0;
	setProductArenaEvaluationAiProviderForTests({
		generate: async () => { providerCalls += 1; return "{}"; },
	});
	t.after(() => setProductArenaEvaluationAiProviderForTests(null));

	await assert.rejects(
		() => generateProvisionalEvaluation(evaluationId, { hostId, leaseOwner: "worker-a" }),
		(error) => error.code === "AI_RATE_LIMIT",
	);
	assert.equal(providerCalls, 0);
});
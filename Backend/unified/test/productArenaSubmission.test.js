import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import ProductChallenge from "../src/modules/productArena/models/ProductChallenge.js";
import ProductEnrollment from "../src/modules/productArena/models/ProductEnrollment.js";
import ProductSubmission from "../src/modules/productArena/models/ProductSubmission.js";
import User from "../src/models/User.js";
import { signToken } from "../src/security/jwt.js";
import { parseSubmissionPagination, validateSubmissionPayload } from "../src/modules/productArena/validators/productSubmissionValidator.js";
import { createSubmission, getMySubmission, updateMySubmission, listChallengeSubmissions } from "../src/modules/productArena/services/productSubmissionService.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("base64url");
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.GOOGLE_CLIENT_ID = "";
process.env.GOOGLE_CLIENT_SECRET = "";
process.env.GOOGLE_REDIRECT_URI = "";
process.env.GITHUB_CLIENT_ID = "";
process.env.GITHUB_CLIENT_SECRET = "";
process.env.GITHUB_REDIRECT_URI = "";

const [{ default: productArenaRouter }] = await Promise.all([
	import("../src/modules/productArena/routes/productArena.js"),
]);

const hostId = "64b000000000000000000001";
const participantId = "64b000000000000000000003";
const otherParticipantId = "64b000000000000000000004";
const challengeId = "64b000000000000000000005";
const submissionId = "64b000000000000000000006";

function responseStub() {
	return {
		statusCode: 200,
		body: undefined,
		headers: {},
		status(code) {
			this.statusCode = code;
			return this;
		},
		json(body) {
			this.body = body;
			return this;
		},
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
	t.after(() => {
		object[property] = original;
	});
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
	override(t, User, "findById", async (lookupId) => ({
		_id: lookupId,
		role,
	}));
	return signToken(id, role);
}

const publishedChallenge = {
	_id: challengeId,
	createdBy: hostId,
	status: "published",
	sourceMode: "manual",
	revision: 0,
	coordinationVersion: 0,
	title: "Community Garden Planner",
	summary: "Plan a shared garden.",
	category: "Productivity",
	difficulty: "Beginner",
	expectedDurationHours: 24,
	problemStatement: "Create a garden tool.",
	objectives: ["Coordinate tasks"],
	requiredFeatures: ["Create tasks"],
	acceptanceCriteria: ["Tasks visible"],
	constraints: [],
	bonusFeatures: [],
	allowedTechnologies: [],
	preferredTechnologies: [],
	rubricWeights: new Map([["usability", 40], ["functionality", 60]]),
	publishedAt: new Date("2026-11-01T00:00:00Z"),
	submissionDeadline: new Date("2027-02-01T00:00:00Z"),
};

const draftChallenge = {
	_id: challengeId,
	createdBy: hostId,
	status: "draft",
	submissionDeadline: undefined,
};

const archivedChallenge = {
	_id: challengeId,
	createdBy: hostId,
	status: "archived",
	submissionDeadline: undefined,
};

const validSubmission = {
	repositoryUrl: "https://github.com/owner/repo",
	deployedUrl: "https://myapp.example.com",
	commitSha: "a".repeat(40),
	description: "A sample product.",
};

test("validateSubmissionPayload accepts valid submission", () => {
	assert.equal(validateSubmissionPayload(validSubmission), null);
});

test("validateSubmissionPayload rejects missing body", () => {
	assert.equal(validateSubmissionPayload(undefined), "Request body must be an object");
	assert.equal(validateSubmissionPayload([]), "Request body must be an object");
});

test("validateSubmissionPayload rejects unsupported fields", () => {
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, createdBy: participantId }),
		"Unsupported submission field: createdBy",
	);
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, status: "withdrawn" }),
		"Unsupported submission field: status",
	);
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, revision: -1 }, { allowRevision: true }),
		"revision must be a non-negative safe integer",
	);
});

test("validateSubmissionPayload rejects invalid GitHub URL", () => {
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, repositoryUrl: "http://github.com/owner/repo" }),
		"repositoryUrl must be a public GitHub repository URL using HTTPS (https://github.com/owner/repo)",
	);
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, repositoryUrl: "https://github.com/owner/repo.git" }),
		"repositoryUrl must be a public GitHub repository URL using HTTPS (https://github.com/owner/repo)",
	);
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, repositoryUrl: "https://gitlab.com/owner/repo" }),
		"repositoryUrl must be a public GitHub repository URL using HTTPS (https://github.com/owner/repo)",
	);
});

test("validateSubmissionPayload rejects invalid deployed URL", () => {
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, deployedUrl: "http://myapp.example.com" }),
		"deployedUrl must be a valid HTTPS URL",
	);
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, deployedUrl: "ftp://myapp.example.com" }),
		"deployedUrl must be a valid HTTPS URL",
	);
});

test("validateSubmissionPayload rejects invalid commit SHA", () => {
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, commitSha: "not-a-sha" }),
		"commitSha must be a 40-character hexadecimal Git commit SHA",
	);
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, commitSha: "a".repeat(39) }),
		"commitSha must be a 40-character hexadecimal Git commit SHA",
	);
});

test("validateSubmissionPayload normalizes commit SHA to lowercase", () => {
	const body = { ...validSubmission, commitSha: "A".repeat(40) };
	assert.equal(validateSubmissionPayload(body), null);
	assert.equal(body.commitSha, "a".repeat(40));
});

test("validateSubmissionPayload rejects oversized description", () => {
	assert.equal(
		validateSubmissionPayload({ ...validSubmission, description: "x".repeat(2001) }),
		"description must be at most 2000 characters",
	);
});

test("parseSubmissionPagination applies defaults and bounds", () => {
	const result = parseSubmissionPagination({});
	assert.deepEqual(result, { page: 1, limit: 20, skip: 0 });

	const result2 = parseSubmissionPagination({ page: "3", limit: "25" });
	assert.deepEqual(result2, { page: 3, limit: 25, skip: 50 });

	assert.equal(parseSubmissionPagination({ page: "0" }).error, "page must be a positive integer no greater than 9007199254740991");
	assert.equal(parseSubmissionPagination({ limit: "0" }).error, "limit must be a positive integer no greater than 100");
	assert.equal(parseSubmissionPagination({ status: "draft" }).error, "Unsupported submission-list parameter: status");
});

test("createSubmission rejects unpublished challenge", async (t) => {
	override(t, ProductChallenge, "findOne", async () => null);
	const result = await createSubmission(challengeId, participantId, validSubmission);
	assert.equal(result.submission, null);
	assert.equal(result.error, "Published challenge not found");
	assert.equal(result.conflict, false);
});

test("createSubmission rejects archived challenge", async (t) => {
	override(t, ProductChallenge, "findOne", async () => archivedChallenge);
	const result = await createSubmission(challengeId, participantId, validSubmission);
	assert.equal(result.submission, null);
	assert.equal(result.error, "Published challenge not found");
});

test("createSubmission rejects non-enrolled participant", async (t) => {
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductEnrollment, "findOne", async () => null);
	const result = await createSubmission(challengeId, participantId, validSubmission);
	assert.equal(result.submission, null);
	assert.equal(result.error, "You must enroll in this challenge before submitting");
});

test("createSubmission rejects duplicate submission", async (t) => {
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductEnrollment, "findOne", async () => ({}));
	override(t, ProductSubmission, "findOne", async () => ({ _id: submissionId }));
	const result = await createSubmission(challengeId, participantId, validSubmission);
	assert.equal(result.submission, null);
	assert.equal(result.error, "You have already submitted for this challenge");
	assert.equal(result.conflict, true);
});

test("createSubmission creates submission for enrolled participant", async (t) => {
	let created;
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductEnrollment, "findOne", async () => ({}));
	override(t, ProductSubmission, "findOne", async () => null);
	override(t, ProductSubmission, "create", async (document) => {
		created = document;
		return { ...document, _id: submissionId };
	});

	const result = await createSubmission(challengeId, participantId, validSubmission);
	assert.equal(result.submission._id, submissionId);
	assert.equal(created.challenge, challengeId);
	assert.equal(created.participant, participantId);
	assert.equal(created.repositoryUrl, validSubmission.repositoryUrl);
	assert.equal(created.status, "submitted");
	assert.equal(result.conflict, false);
});

test("createSubmission strips server-controlled fields", async (t) => {
	let created;
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductEnrollment, "findOne", async () => ({}));
	override(t, ProductSubmission, "findOne", async () => null);
	override(t, ProductSubmission, "create", async (document) => {
		created = document;
		return document;
	});

	await createSubmission(challengeId, participantId, {
		...validSubmission,
		challenge: "64b000000000000000000099",
		participant: otherParticipantId,
		status: "withdrawn",
		revision: 99,
	});
	assert.equal(created.challenge, challengeId);
	assert.equal(created.participant, participantId);
	assert.equal(created.status, "submitted");
	assert.equal(created.revision, 0);
});

test("getMySubmission scopes by participant", async (t) => {
	let filter;
	override(t, ProductSubmission, "findOne", async (value) => {
		filter = value;
		return null;
	});
	await getMySubmission(challengeId, participantId);
	assert.deepEqual(filter, { challenge: challengeId, participant: participantId, status: "submitted" });
});

test("updateMySubmission rejects unpublished challenge", async (t) => {
	override(t, ProductChallenge, "findOne", async () => null);
	const result = await updateMySubmission(challengeId, participantId, 0, validSubmission);
	assert.equal(result.submission, null);
	assert.equal(result.error, "Published challenge not found");
});

test("updateMySubmission rejects stale revision with 409", async (t) => {
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductSubmission, "updateOwnedSubmission", async () => null);
	override(t, ProductSubmission, "findOne", async () => ({ _id: submissionId }));
	const result = await updateMySubmission(challengeId, participantId, 5, validSubmission);
	assert.equal(result.conflict, true);
	assert.equal(result.notFound, false);
});

test("updateMySubmission updates owned submission", async (t) => {
	let options;
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductSubmission, "updateOwnedSubmission", async (value) => {
		options = value;
		return { _id: submissionId, participant: participantId, ...validSubmission, revision: 2 };
	});

	const result = await updateMySubmission(challengeId, participantId, 1, validSubmission);
	assert.equal(result.conflict, false);
	assert.deepEqual(options, {
		id: challengeId,
		participant: participantId,
		expectedRevision: 1,
		content: validSubmission,
	});
});

test("updateMySubmission strips server-controlled fields", async (t) => {
	let options;
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductSubmission, "updateOwnedSubmission", async (value) => {
		options = value;
		return { _id: submissionId };
	});

	await updateMySubmission(challengeId, participantId, 0, {
		...validSubmission,
		challenge: "64b000000000000000000099",
		participant: otherParticipantId,
		status: "withdrawn",
		revision: 99,
	});
	assert.equal(options.content.challenge, undefined);
	assert.equal(options.content.participant, undefined);
	assert.equal(options.content.status, undefined);
	assert.equal(options.content.revision, undefined);
});

test("concurrent submission updates with the same revision allow only one write", async (t) => {
	let revision = 2;
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductSubmission, "updateOwnedSubmission", async ({ expectedRevision }) => {
		if (expectedRevision !== revision) return null;
		revision += 1;
		return { _id: submissionId, challenge: challengeId, participant: participantId, revision };
	});
	override(t, ProductSubmission, "findOne", async () => ({ _id: submissionId }));

	const results = await Promise.all([
		updateMySubmission(challengeId, participantId, 2, validSubmission),
		updateMySubmission(challengeId, participantId, 2, validSubmission),
	]);
	assert.equal(results.filter((result) => result.submission).length, 1);
	assert.equal(results.filter((result) => result.conflict).length, 1);
});

test("model update query binds participant edits to the challenge and participant", () => {
	const query = ProductSubmission.updateOwnedSubmission({
		id: challengeId,
		participant: participantId,
		expectedRevision: 0,
		content: { ...validSubmission, challenge: otherParticipantId, status: "withdrawn" },
	});
	assert.deepEqual(query.getFilter().challenge, challengeId);
	assert.deepEqual(query.getFilter().participant, participantId);
	assert.deepEqual(query.getUpdate().$set, validSubmission);
});

test("listChallengeSubmissions verifies host ownership", async (t) => {
	let filter;
	override(t, ProductChallenge, "findOne", async (value) => {
		filter = value;
		return null;
	});
	const result = await listChallengeSubmissions(challengeId, hostId, { page: 1, limit: 20, skip: 0 });
	assert.deepEqual(filter, { _id: challengeId, createdBy: hostId });
	assert.equal(result.error, "Challenge not found");
});

test("listChallengeSubmissions returns paginated submissions", async (t) => {
	let findFilter;
	let countFilter;
	const query = {
		sort() { return this; },
		skip() { return this; },
		limit() { return this; },
		populate() { return Promise.resolve([]); },
	};
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductSubmission, "find", (filter) => {
		findFilter = filter;
		return query;
	});
	override(t, ProductSubmission, "countDocuments", async (filter) => {
		countFilter = filter;
		return 0;
	});

	const result = await listChallengeSubmissions(challengeId, hostId, { page: 1, limit: 20, skip: 0 });
	assert.deepEqual(findFilter, { challenge: challengeId, status: "submitted" });
	assert.deepEqual(countFilter, { challenge: challengeId, status: "submitted" });
	assert.deepEqual(result.pagination, { page: 1, limit: 20, total: 0, totalPages: 0 });
	assert.equal(result.error, null);
});

test("routes reject unauthenticated submission creation", async () => {
	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/submissions", request({ id: challengeId }), res);
	assert.equal(res.statusCode, 401);
});

test("routes reject participant accessing host submission list", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	const res = responseStub();
	await invokeRoute(productArenaRouter, "get", "/challenges/:id/submissions", request({ id: challengeId, token }), res);
	assert.equal(res.statusCode, 403);
});

test("routes reject host creating submission", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/submissions", request({ id: challengeId, token, body: validSubmission }), res);
	assert.equal(res.statusCode, 403);
});

test("route creates submission for enrolled participant", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	let created;
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductEnrollment, "findOne", async () => ({}));
	override(t, ProductSubmission, "findOne", async () => null);
	override(t, ProductSubmission, "create", async (document) => {
		created = document;
		return { ...document, _id: submissionId };
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/submissions", request({ id: challengeId, token, body: validSubmission }), res);
	assert.equal(res.statusCode, 201);
	assert.equal(created.participant, participantId);
});

test("route rejects submission after deadline", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	const pastDeadline = { ...publishedChallenge, submissionDeadline: new Date("2020-01-01T00:00:00Z") };
	override(t, ProductChallenge, "findOne", async () => pastDeadline);

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/submissions", request({ id: challengeId, token, body: validSubmission }), res);
	assert.equal(res.statusCode, 422);
	assert.equal(res.body.message, "Submission deadline has passed");
});

test("route rejects submission for draft challenge", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	override(t, ProductChallenge, "findOne", async () => draftChallenge);

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/submissions", request({ id: challengeId, token, body: validSubmission }), res);
	assert.equal(res.statusCode, 404);
	assert.equal(res.body.message, "Published challenge not found");
});

test("route rejects invalid submission payload", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/submissions", request({ id: challengeId, token, body: { repositoryUrl: "not-a-url" } }), res);
	assert.equal(res.statusCode, 400);
});

test("route rejects stale revision on update with 409", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	override(t, ProductChallenge, "findOne", async () => publishedChallenge);
	override(t, ProductSubmission, "updateOwnedSubmission", async () => null);
	override(t, ProductSubmission, "findOne", async () => ({ _id: submissionId }));

	const res = responseStub();
	await invokeRoute(productArenaRouter, "put", "/challenges/:id/submissions/mine", request({ id: challengeId, token, body: { ...validSubmission, revision: 5 } }), res);
	assert.equal(res.statusCode, 409);
});

test("route rejects client-controlled fields on update", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	let updateCalled = false;
	override(t, ProductSubmission, "updateOwnedSubmission", async () => { updateCalled = true; });

	const res = responseStub();
	await invokeRoute(productArenaRouter, "put", "/challenges/:id/submissions/mine", request({ id: challengeId, token, body: { ...validSubmission, challenge: "other", participant: otherParticipantId, status: "withdrawn", revision: 0 } }), res);
	assert.equal(res.statusCode, 400);
	assert.equal(updateCalled, false);
});

test("model rejects uncontrolled write paths", async () => {
	await assert.rejects(() => ProductSubmission.bulkWrite([]), /Bulk Product Arena submission writes are not supported/);
	await assert.rejects(() => ProductSubmission.insertMany([]), /Bulk Product Arena submission inserts are not supported/);
});

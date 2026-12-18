import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import ProductChallenge from "../src/modules/productArena/models/ProductChallenge.js";
import ProductEnrollment from "../src/modules/productArena/models/ProductEnrollment.js";
import User from "../src/models/User.js";
import {
	DEFAULT_CHALLENGE_PAGE_SIZE,
	MAX_CHALLENGE_PAGE_SIZE,
	getPublishErrors,
	parseChallengePagination,
} from "../src/modules/productArena/validators/productChallengeValidator.js";
import {
	archiveHostChallenge,
	publishHostDraft,
	updateHostDraft,
} from "../src/modules/productArena/services/productChallengeService.js";
import { enrollParticipant } from "../src/modules/productArena/services/productEnrollmentService.js";
import {
	ProductArenaTransactionsUnavailableError,
} from "../src/modules/productArena/services/productArenaTransaction.js";
import { startAfterProductArenaIndexes } from "../src/modules/productArena/services/productArenaStartup.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("base64url");
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.GOOGLE_CLIENT_ID = "";
process.env.GOOGLE_CLIENT_SECRET = "";
process.env.GOOGLE_REDIRECT_URI = "";
process.env.GITHUB_CLIENT_ID = "";
process.env.GITHUB_CLIENT_SECRET = "";
process.env.GITHUB_REDIRECT_URI = "";

const [{ default: productArenaRouter }, { signToken }] = await Promise.all([
	import("../src/modules/productArena/routes/productArena.js"),
	import("../src/security/jwt.js"),
]);

const hostId = "64b000000000000000000001";
const secondHostId = "64b000000000000000000002";
const participantId = "64b000000000000000000003";
const otherParticipantId = "64b000000000000000000004";
const challengeId = "64b000000000000000000005";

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

function makeSession({ withTransaction } = {}) {
	let active = false;
	return {
		inTransaction: () => active,
		async withTransaction(callback) {
			active = true;
			try {
				if (withTransaction) return await withTransaction(callback);
				return await callback();
			} finally {
				active = false;
			}
		},
		async endSession() {},
	};
}

function makeSerializedSessionFactory() {
	let tail = Promise.resolve();
	return async () => {
		let active = false;
		return {
			inTransaction: () => active,
			async withTransaction(callback) {
				const previous = tail;
				let release;
				tail = new Promise((resolve) => {
					release = resolve;
				});
				await previous;
				active = true;
				try {
					return await callback();
				} finally {
					active = false;
					release();
				}
			},
			async endSession() {},
		};
	};
}

function useSession(t, session) {
	override(t, mongoose, "startSession", async () => session);
}

function authenticateAs(t, id, role) {
	override(t, User, "findById", async (lookupId) => ({
		_id: lookupId,
		role,
	}));
	return signToken(id, role);
}

function completeDraft(overrides = {}) {
	return {
		title: "Community Garden Planner",
		summary: "Plan a shared garden with clear tasks.",
		category: "Productivity",
		difficulty: "Beginner",
		expectedDurationHours: 24,
		problemStatement: "Create a tool for coordinating a community garden.",
		objectives: ["Make tasks easy to coordinate"],
		requiredFeatures: ["Create and assign garden tasks"],
		acceptanceCriteria: ["Users can see assigned tasks"],
		constraints: [],
		bonusFeatures: [],
		allowedTechnologies: [],
		preferredTechnologies: [],
		rubricWeights: { usability: 40, functionality: 60 },
		...overrides,
	};
}

test("public listing filters to published Product Arena challenges", async (t) => {
	let filter;
	let skip;
	let limit;
	const query = {
		sort() { return this; },
		skip(value) { skip = value; return this; },
		limit(value) {
			limit = value;
			return Promise.resolve([{ _id: challengeId, status: "published" }]);
		},
	};
	override(t, ProductChallenge, "find", (value) => {
		filter = value;
		return query;
	});
	override(t, ProductChallenge, "countDocuments", async (value) => {
		assert.deepEqual(value, { status: "published" });
		return 41;
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "get", "/challenges", request(), res);

	assert.deepEqual(filter, { status: "published" });
	assert.equal(skip, 0);
	assert.equal(limit, DEFAULT_CHALLENGE_PAGE_SIZE);
	assert.equal(res.statusCode, 200);
	assert.equal(res.body.data[0].status, "published");
	assert.deepEqual(res.body.pagination, {
		page: 1,
		limit: DEFAULT_CHALLENGE_PAGE_SIZE,
		total: 41,
		totalPages: Math.ceil(41 / DEFAULT_CHALLENGE_PAGE_SIZE),
	});
});

test("public challenge pagination applies bounded page and limit values", async (t) => {
	let skip;
	let limit;
	let findFilter;
	const query = {
		sort() { return this; },
		skip(value) { skip = value; return this; },
		limit(value) { limit = value; return Promise.resolve([]); },
	};
	override(t, ProductChallenge, "find", (filter) => {
		findFilter = filter;
		return query;
	});
	override(t, ProductChallenge, "countDocuments", async () => 0);

	const res = responseStub();
	await invokeRoute(productArenaRouter, "get", "/challenges", request({
		query: { page: "3", limit: "25" },
	}), res);
	assert.equal(res.statusCode, 200);
	assert.equal(skip, 50);
	assert.equal(limit, 25);
	assert.deepEqual(findFilter, { status: "published" });
	assert.deepEqual(res.body.pagination, { page: 3, limit: 25, total: 0, totalPages: 0 });
});

test("pagination rejects invalid values and client-supplied challenge filters", async () => {
	assert.equal(parseChallengePagination({ page: "0" }).error, "page must be a positive integer no greater than 9007199254740991");
	assert.equal(parseChallengePagination({ limit: String(MAX_CHALLENGE_PAGE_SIZE + 1) }).error,
		`limit must be a positive integer no greater than ${MAX_CHALLENGE_PAGE_SIZE}`);
	assert.equal(parseChallengePagination({ page: ["1"] }).error, "page must be a positive integer");

	for (const query of [
		{ page: "abc" },
		{ limit: "0" },
		{ status: "draft" },
		{ filter: JSON.stringify({ status: "archived" }) },
	]) {
		const res = responseStub();
		await invokeRoute(productArenaRouter, "get", "/challenges", request({ query }), res);
		assert.equal(res.statusCode, 400);
	}
});

test("participants and public users can retrieve published details but not drafts", async (t) => {
	let filter;
	override(t, ProductChallenge, "findOne", async (value) => {
		filter = value;
		return value.status === "published" ? { _id: challengeId, status: "published" } : null;
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "get", "/challenges/:id", request({ id: challengeId }), res);

	assert.deepEqual(filter, { _id: challengeId, status: "published" });
	assert.equal(res.statusCode, 200);
	assert.equal(res.body.data.status, "published");
});

test("participants cannot create, edit, publish, or archive Product Arena challenges", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	const operations = [
		["post", "/challenges", {}],
		["put", "/challenges/:id", { id: challengeId }],
		["post", "/challenges/:id/publish", { id: challengeId }],
		["post", "/challenges/:id/archive", { id: challengeId }],
	];
	for (const [method, path, requestOptions] of operations) {
		const res = responseStub();
		await invokeRoute(productArenaRouter, method, path, request({
			...requestOptions,
			token,
			body: method === "put" ? { title: "Not allowed" } : {},
		}), res);
		assert.equal(res.statusCode, 403, `${method.toUpperCase()} ${path}`);
	}
});

test("hosts create manual drafts with authenticated ownership and list only their own", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	let created;
	let listFilter;
	override(t, ProductChallenge, "create", async (document) => {
		created = document;
		return document;
	});
	const listQuery = { sort: async () => [] };
	override(t, ProductChallenge, "find", (filter) => {
		listFilter = filter;
		return listQuery;
	});

	const createRes = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges", request({
		token,
		body: { title: "My draft" },
	}), createRes);
	assert.equal(createRes.statusCode, 201);
	assert.equal(created.createdBy, hostId);
	assert.equal(created.sourceMode, "manual");
	assert.equal(created.status, "draft");

	const listRes = responseStub();
	await invokeRoute(productArenaRouter, "get", "/challenges/mine", request({ token }), listRes);
	assert.deepEqual(listFilter, { createdBy: hostId });
	assert.equal(listRes.statusCode, 200);
});

test("clients cannot set challenge ownership, source mode, or lifecycle status", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	let createCalled = false;
	override(t, ProductChallenge, "create", async () => {
		createCalled = true;
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges", request({
		token,
		body: { title: "Spoofed", createdBy: secondHostId, status: "published" },
	}), res);

	assert.equal(res.statusCode, 400);
	assert.equal(createCalled, false);
});

test("hosts retrieve only their own drafts and cannot change another host's challenge", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	let filter;
	override(t, ProductChallenge, "updateOwnedDraft", async (value) => {
		filter = value;
		return null;
	});
	override(t, ProductChallenge, "findOne", async () => null);

	const updateRes = responseStub();
	await invokeRoute(productArenaRouter, "put", "/challenges/:id", request({
		id: challengeId,
		token,
		body: { revision: 0, title: "Attempted edit" },
	}), updateRes);
	assert.equal(updateRes.statusCode, 404);
	assert.deepEqual(filter, {
		id: challengeId,
		createdBy: hostId,
		expectedRevision: 0,
		content: { title: "Attempted edit" },
	});

	const draftRes = responseStub();
	await invokeRoute(productArenaRouter, "get", "/challenges/mine/:id", request({
		id: challengeId,
		token,
	}), draftRes);
	assert.equal(draftRes.statusCode, 404);
});

test("hosts can update a draft they own", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	let options;
	override(t, ProductChallenge, "updateOwnedDraft", async (value) => {
		options = value;
		return { _id: challengeId, createdBy: hostId, status: "draft", title: "Updated draft" };
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "put", "/challenges/:id", request({
		id: challengeId,
		token,
		body: { revision: 4, title: "Updated draft" },
	}), res);
	assert.equal(res.statusCode, 200);
	assert.deepEqual(options, {
		id: challengeId,
		createdBy: hostId,
		expectedRevision: 4,
		content: { title: "Updated draft" },
	});
});

test("draft update service uses an expected revision and increments it atomically", async (t) => {
	let filter;
	let update;
	override(t, ProductChallenge, "findOneAndUpdate", (queryFilter, queryUpdate) => {
		filter = queryFilter;
		update = queryUpdate;
		return Promise.resolve({ _id: challengeId, revision: 8 });
	});

	await ProductChallenge.updateOwnedDraft({
		id: challengeId,
		createdBy: hostId,
		expectedRevision: 7,
		content: { title: "Revised" },
	});

	assert.deepEqual(filter, {
		_id: challengeId,
		createdBy: hostId,
		status: "draft",
		revision: 7,
	});
	assert.deepEqual(update, {
		$set: { title: "Revised" },
		$inc: { revision: 1, coordinationVersion: 1 },
	});
});

test("simultaneous draft edits with the same revision conflict instead of overwriting", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	const state = { status: "draft", revision: 3, title: "Original" };
	override(t, ProductChallenge, "updateOwnedDraft", async ({ expectedRevision, content }) => {
		if (state.status !== "draft" || state.revision !== expectedRevision) return null;
		Object.assign(state, content);
		state.revision += 1;
		return { ...state };
	});
	override(t, ProductChallenge, "findOne", async () => ({ ...state }));

	const first = responseStub();
	await invokeRoute(productArenaRouter, "put", "/challenges/:id", request({
		id: challengeId,
		token,
		body: { revision: 3, title: "First edit" },
	}), first);
	const stale = responseStub();
	await invokeRoute(productArenaRouter, "put", "/challenges/:id", request({
		id: challengeId,
		token,
		body: { revision: 3, title: "Stale edit" },
	}), stale);

	assert.equal(first.statusCode, 200);
	assert.equal(stale.statusCode, 409);
	assert.equal(state.title, "First edit");
	assert.equal(state.revision, 4);
});

test("hosts can explicitly publish a complete draft only when rubric weights total 100", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	let updateFilter;
	let update;
	override(t, ProductChallenge, "findOne", async (filter) => ({
		...completeDraft(),
		revision: 6,
		_id: filter._id,
		createdBy: filter.createdBy,
		status: "draft",
	}));
	override(t, ProductChallenge, "publishDraftRevision", async (changes) => {
		update = changes;
		return { _id: challengeId, status: "published", publishedAt: new Date() };
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/publish", request({
		id: challengeId,
		token,
	}), res);

	assert.equal(res.statusCode, 200);
	assert.equal(update.id, challengeId);
	assert.equal(update.createdBy, hostId);
	assert.equal(update.expectedRevision, 6);
	assert.ok(update.publishedAt instanceof Date);
	assert.deepEqual(getPublishErrors(completeDraft({ rubricWeights: { quality: 70 } })).length, 1);
});

test("publication conflicts if an edit changes the validated revision", async (t) => {
	const state = {
		...completeDraft(),
		_id: challengeId,
		createdBy: hostId,
		status: "draft",
		revision: 11,
	};
	override(t, ProductChallenge, "findOne", async () => {
		const validatedSnapshot = { ...state };
		state.revision += 1;
		state.acceptanceCriteria = [];
		return validatedSnapshot;
	});
	override(t, ProductChallenge, "publishDraftRevision", async ({ expectedRevision }) => {
		if (state.status !== "draft" || state.revision !== expectedRevision) return null;
		state.status = "published";
		return { ...state };
	});

	const result = await publishHostDraft(challengeId, hostId);
	assert.deepEqual(result.errors, []);
	assert.equal(result.conflict, true);
	assert.equal(state.status, "draft");
	assert.equal(state.revision, 12);
});

test("a successful publication makes subsequent draft edits conflict", async (t) => {
	const state = {
		...completeDraft(),
		_id: challengeId,
		createdBy: hostId,
		status: "draft",
		revision: 2,
	};
	override(t, ProductChallenge, "findOne", async () => ({ ...state }));
	override(t, ProductChallenge, "publishDraftRevision", async ({ expectedRevision }) => {
		if (state.status !== "draft" || state.revision !== expectedRevision) return null;
		state.status = "published";
		return { ...state };
	});
	override(t, ProductChallenge, "updateOwnedDraft", async () => null);

	const publication = await publishHostDraft(challengeId, hostId);
	const edit = await updateHostDraft(challengeId, hostId, 2, { title: "too late" });
	assert.equal(publication.challenge.status, "published");
	assert.equal(edit.conflict, true);
	assert.equal(edit.challenge, null);
});

test("hosts can archive only a challenge they own", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	const session = makeSession();
	useSession(t, session);
	let ownership;
	override(t, ProductChallenge, "archiveOwnedChallenge", async (value) => {
		assert.equal(value.session.inTransaction(), true);
		ownership = value;
		return { _id: challengeId, createdBy: hostId, status: "archived" };
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/archive", request({
		id: challengeId,
		token,
	}), res);
	assert.equal(res.statusCode, 200);
	assert.equal(ownership.id, challengeId);
	assert.equal(ownership.createdBy, hostId);
});

test("archive and enrollment serialize through the challenge transaction", async (t) => {
	let status = "published";
	const enrollmentRows = [];
	let signalEnrollmentStarted;
	let releaseEnrollment;
	const enrollmentStarted = new Promise((resolve) => {
		signalEnrollmentStarted = resolve;
	});
	const enrollmentGate = new Promise((resolve) => {
		releaseEnrollment = resolve;
	});
	const startSession = makeSerializedSessionFactory();
	override(t, ProductChallenge, "coordinateEnrollment", async ({ session }) => {
		assert.equal(session.inTransaction(), true);
		if (status !== "published") return null;
		return { _id: challengeId, status };
	});
	override(t, ProductChallenge, "archiveOwnedChallenge", async ({ session }) => {
		assert.equal(session.inTransaction(), true);
		if (status === "archived") return null;
		status = "archived";
		return { _id: challengeId, status };
	});
	override(t, ProductEnrollment, "create", async ([document], { session }) => {
		assert.equal(session.inTransaction(), true);
		enrollmentRows.push(document);
		signalEnrollmentStarted();
		await enrollmentGate;
		return [document];
	});

	const enrollment = enrollParticipant(challengeId, participantId, { startSession });
	await enrollmentStarted;
	const archive = archiveHostChallenge(challengeId, hostId, { startSession });
	releaseEnrollment();
	const [created, archived] = await Promise.all([enrollment, archive]);

	assert.equal(created.participant, participantId);
	assert.equal(archived.status, "archived");
	assert.equal(status, "archived");
	assert.equal(enrollmentRows.length, 1);
});

test("an archive that wins transaction ordering prevents a later enrollment", async (t) => {
	let status = "published";
	const startSession = makeSerializedSessionFactory();
	override(t, ProductChallenge, "archiveOwnedChallenge", async () => {
		status = "archived";
		return { _id: challengeId, status };
	});
	override(t, ProductChallenge, "coordinateEnrollment", async () =>
		status === "published" ? { _id: challengeId, status } : null,
	);
	let createCalled = false;
	override(t, ProductEnrollment, "create", async () => {
		createCalled = true;
		return [];
	});

	const archived = await archiveHostChallenge(challengeId, hostId, { startSession });
	const enrollment = await enrollParticipant(challengeId, participantId, { startSession });

	assert.equal(archived.status, "archived");
	assert.equal(enrollment, null);
	assert.equal(createCalled, false);
});

test("transaction failure cannot leave a partial enrollment", async (t) => {
	let rows = [];
	const session = makeSession({
		withTransaction: async (callback) => {
			const before = rows.slice();
			try {
				await callback();
				throw new Error("commit failed");
			} catch (error) {
				rows = before;
				throw error;
			}
		},
	});
	override(t, ProductChallenge, "coordinateEnrollment", async () => ({
		_id: challengeId,
		status: "published",
	}));
	override(t, ProductEnrollment, "create", async ([document]) => {
		rows.push(document);
		return [document];
	});

	await assert.rejects(
		enrollParticipant(challengeId, participantId, { startSession: async () => session }),
		/commit failed/,
	);
	assert.deepEqual(rows, []);
});

test("unsupported transaction deployments fail safely without enrolling", async (t) => {
	const session = makeSession({
		withTransaction: async () => {
			throw new Error("Transaction numbers are only allowed on a replica set member or mongos");
		},
	});
	let coordinationCalled = false;
	override(t, ProductChallenge, "coordinateEnrollment", async () => {
		coordinationCalled = true;
	});

	await assert.rejects(
		enrollParticipant(challengeId, participantId, { startSession: async () => session }),
		ProductArenaTransactionsUnavailableError,
	);
	assert.equal(coordinationCalled, false);

	const token = authenticateAs(t, participantId, "participant");
	useSession(t, session);
	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/enroll", request({
		id: challengeId,
		token,
	}), res);
	assert.equal(res.statusCode, 503);
});

test("concurrent duplicate enrollments leave one row under transaction coordination", async (t) => {
	const startSession = makeSerializedSessionFactory();
	const enrollmentRows = [];
	override(t, ProductChallenge, "coordinateEnrollment", async ({ session }) => {
		assert.equal(session.inTransaction(), true);
		return { _id: challengeId, status: "published" };
	});
	override(t, ProductEnrollment, "create", async ([document]) => {
		if (enrollmentRows.some((row) => row.participant === document.participant)) {
			const error = new Error("duplicate key");
			error.code = 11000;
			throw error;
		}
		enrollmentRows.push(document);
		return [document];
	});

	const results = await Promise.allSettled([
		enrollParticipant(challengeId, participantId, { startSession }),
		enrollParticipant(challengeId, participantId, { startSession }),
	]);
	assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
	assert.equal(results.filter((result) => result.status === "rejected").length, 1);
	assert.equal(enrollmentRows.length, 1);
});

test("Product Arena indexes finish creating before the server listens", async () => {
	const events = [];
	const challengeModel = {
		async createIndexes() {
			await new Promise((resolve) => setTimeout(resolve, 5));
			events.push("challenge-indexes");
		},
	};
	const enrollmentModel = {
		async createIndexes() {
			await new Promise((resolve) => setTimeout(resolve, 1));
			events.push("enrollment-indexes");
		},
	};
	const startServer = () => {
		assert.deepEqual(events.sort(), ["challenge-indexes", "enrollment-indexes"]);
		events.push("listen");
	};

	await startAfterProductArenaIndexes({
		ProductChallengeModel: challengeModel,
		ProductEnrollmentModel: enrollmentModel,
		startServer,
	});
	assert.equal(events.at(-1), "listen");
});

test("Product Arena index failure prevents the server from listening", async () => {
	let listening = false;
	await assert.rejects(
		startAfterProductArenaIndexes({
			ProductChallengeModel: { async createIndexes() { throw new Error("index creation failed"); } },
			ProductEnrollmentModel: { async createIndexes() {} },
			startServer() { listening = true; },
		}),
		/index creation failed/,
	);
	assert.equal(listening, false);
});

test("hosts cannot publish incomplete drafts or drafts with invalid rubric totals", async (t) => {
	const token = authenticateAs(t, hostId, "host");
	let updateCalled = false;
	override(t, ProductChallenge, "findOne", async (filter) => ({
		_id: filter._id,
		createdBy: filter.createdBy,
		status: "draft",
		revision: 0,
		...completeDraft({ rubricWeights: { usability: 40, functionality: 50 } }),
	}));
	override(t, ProductChallenge, "publishDraftRevision", async () => {
		updateCalled = true;
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/publish", request({
		id: challengeId,
		token,
	}), res);

	assert.equal(res.statusCode, 422);
	assert.equal(res.body.success, false);
	assert.ok(res.body.errors.some((message) => message.includes("rubricWeights")));
	assert.equal(updateCalled, false);
});

test("the model accepts only published challenges whose rubric totals 100", async () => {
	const valid = new ProductChallenge({
		_id: challengeId,
		createdBy: hostId,
		sourceMode: "manual",
		status: "published",
		publishedAt: new Date(),
		...completeDraft(),
	});
	await assert.doesNotReject(valid.validate());

	const invalid = new ProductChallenge({
		_id: challengeId,
		createdBy: hostId,
		sourceMode: "manual",
		status: "published",
		publishedAt: new Date(),
		...completeDraft({ rubricWeights: { usability: 40, functionality: 50 } }),
	});
	await assert.rejects(invalid.validate(), { name: "ValidationError" });
});

test("uncontrolled query, replacement, bulk, insert, and delete writes are rejected", async () => {
	const queries = [
		ProductChallenge.findOneAndUpdate({ _id: challengeId }, { $set: { status: "published" } }),
		ProductChallenge.findByIdAndUpdate(challengeId, { $set: { title: "Changed" } }),
		ProductChallenge.updateOne({ _id: challengeId }, { $set: { title: "Changed" } }),
		ProductChallenge.updateMany({}, { $set: { title: "Changed" } }),
		ProductChallenge.replaceOne({ _id: challengeId }, { title: "Changed" }),
		ProductChallenge.findOneAndReplace({ _id: challengeId }, { title: "Changed" }),
		ProductChallenge.findOneAndUpdate(
			{ _id: challengeId },
			{ $set: { status: "archived", title: "Combined bypass" } },
		),
	];
	for (const query of queries) {
		await assert.rejects(query.exec(), /not supported/);
	}
	await assert.rejects(
		ProductChallenge.bulkWrite([{
			updateOne: {
				filter: { _id: challengeId },
				update: { $set: { title: "Changed" } },
			},
		}]),
		/Bulk Product Arena writes are not supported/,
	);
	await assert.rejects(
		ProductChallenge.insertMany([{ status: "published" }]),
		/Bulk Product Arena inserts are not supported/,
	);
});

test("published challenge content cannot be changed by saving a document", async (t) => {
	const challenge = new ProductChallenge({
		_id: challengeId,
		createdBy: hostId,
		sourceMode: "manual",
		status: "draft",
		...completeDraft(),
	});
	challenge.isNew = false;
	challenge.title = "Mutated after publication";

	await assert.rejects(
		challenge.save(),
		/Existing Product Arena challenges must be changed through revision-checked services/,
	);
});

test("participants enroll using their authenticated identity; duplicates return conflict", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	const session = makeSession();
	useSession(t, session);
	let enrollment;
	let duplicate = false;
	override(t, ProductChallenge, "coordinateEnrollment", async ({ id, session: activeSession }) => {
		assert.equal(id, challengeId);
		assert.equal(activeSession.inTransaction(), true);
		return { _id: challengeId, status: "published" };
	});
	override(t, ProductEnrollment, "create", async (documents, options) => {
		assert.equal(options.session.inTransaction(), true);
		if (duplicate) {
			const error = new Error("duplicate key");
			error.code = 11000;
			throw error;
		}
		[enrollment] = documents;
		return documents;
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/enroll", request({
		id: challengeId,
		token,
	}), res);
	assert.equal(res.statusCode, 201);
	assert.equal(enrollment.participant, participantId);
	assert.equal(enrollment.challenge, challengeId);

	duplicate = true;
	const duplicateRes = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/enroll", request({
		id: challengeId,
		token,
	}), duplicateRes);
	assert.equal(duplicateRes.statusCode, 409);
});

test("participants cannot enroll in drafts or archived challenges", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	useSession(t, makeSession());
	override(t, ProductChallenge, "coordinateEnrollment", async () => null);
	let createCalled = false;
	override(t, ProductEnrollment, "create", async () => {
		createCalled = true;
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/enroll", request({
		id: challengeId,
		token,
	}), res);
	assert.equal(res.statusCode, 404);
	assert.equal(createCalled, false);
});

test("enrollment requires authentication", async () => {
	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/enroll", request({
		id: challengeId,
	}), res);
	assert.equal(res.statusCode, 401);
});

test("participants cannot impersonate another participant in enrollment requests", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	let createCalled = false;
	override(t, ProductEnrollment, "create", async () => {
		createCalled = true;
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges/:id/enroll", request({
		id: challengeId,
		token,
		body: { participant: otherParticipantId },
	}), res);
	assert.equal(res.statusCode, 400);
	assert.equal(createCalled, false);
});

test("participants can view only their own enrollments", async (t) => {
	const token = authenticateAs(t, participantId, "participant");
	let filter;
	const query = {
		populate() { return this; },
		sort: async () => [{ participant: participantId }],
	};
	override(t, ProductEnrollment, "find", (value) => {
		filter = value;
		return query;
	});

	const res = responseStub();
	await invokeRoute(productArenaRouter, "get", "/enrollments/mine", request({ token }), res);
	assert.deepEqual(filter, { participant: participantId });
	assert.equal(res.statusCode, 200);
});

test("invalid challenge identifiers and payloads fail safely", async (t) => {
	const hostToken = authenticateAs(t, hostId, "host");
	const invalidId = responseStub();
	await invokeRoute(productArenaRouter, "get", "/challenges/:id", request({ id: "not-an-id" }), invalidId);
	assert.equal(invalidId.statusCode, 400);

	const invalidPayload = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges", request({
		token: hostToken,
		body: { difficulty: "Impossible" },
	}), invalidPayload);
	assert.equal(invalidPayload.statusCode, 400);

	const invalidWeights = responseStub();
	await invokeRoute(productArenaRouter, "post", "/challenges", request({
		token: hostToken,
		body: { rubricWeights: { quality: 101 } },
	}), invalidWeights);
	assert.equal(invalidWeights.statusCode, 400);
});

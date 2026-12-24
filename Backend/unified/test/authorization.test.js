import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";
import Challenge from "../src/models/Challenge.js";
import Submission from "../src/models/Submission.js";
import Contact from "../src/models/Contact.js";
import Profile from "../src/models/Profile.js";
import {
	createAuthenticateToken,
	requireResourceOwner,
	requireRole,
} from "../src/middleware/auth.js";
import { signToken } from "../src/security/jwt.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("base64url");
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.GOOGLE_CLIENT_ID = "";
process.env.GOOGLE_CLIENT_SECRET = "";
process.env.GOOGLE_REDIRECT_URI = "";
process.env.GITHUB_CLIENT_ID = "";
process.env.GITHUB_CLIENT_SECRET = "";
process.env.GITHUB_REDIRECT_URI = "";

const [
	{ default: authRouter },
	{ default: challengesRouter },
	{ default: submissionsRouter },
	{ default: contactRouter },
	{ default: profileRouter },
	{ default: leaderboardRouter },
] = await Promise.all([
	import("../src/routes/auth.js"),
	import("../src/routes/challenges.js"),
	import("../src/routes/submissions.js"),
	import("../src/routes/contact.js"),
	import("../src/routes/profile.js"),
	import("../src/routes/leaderboard.js"),
]);

const participantId = "64b000000000000000000001";
const otherParticipantId = "64b000000000000000000002";
const challengeId = "64b000000000000000000003";

function responseStub() {
	return {
		statusCode: 200,
		body: undefined,
		status(code) {
			this.statusCode = code;
			return this;
		},
		json(body) {
			this.body = body;
			return this;
		},
		append(name, value) {
			this.headers ||= {};
			this.headers[name] = [...(this.headers[name] || []), value];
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

function request({ token, body = {}, query = {}, params = {} } = {}) {
	return {
		headers: token ? { authorization: `Bearer ${token}` } : {},
		body,
		query,
		params,
	};
}

test("authentication rejects missing and invalid bearer tokens", async () => {
	const middleware = createAuthenticateToken({
		verifyJwt: () => {
			throw new Error("invalid");
		},
		findUserById: async () => null,
	});
	const missingResponse = responseStub();
	await middleware(request(), missingResponse, () => assert.fail("next must not run"));
	assert.equal(missingResponse.statusCode, 401);

	const invalidResponse = responseStub();
	await middleware(request({ token: "bad-token" }), invalidResponse, () => assert.fail("next must not run"));
	assert.equal(invalidResponse.statusCode, 401);
});

test("bearer authentication rejects disabled accounts and stale token versions", async () => {
  for (const user of [
    { _id: participantId, role: "participant", disabled: true, tokenVersion: 1 },
    { _id: participantId, role: "participant", isActive: false, tokenVersion: 1 },
    { _id: participantId, role: "participant", status: "suspended", tokenVersion: 1 },
    { _id: participantId, role: "participant", tokenVersion: 2 },
  ]) {
    const middleware = createAuthenticateToken({
      verifyJwt: () => ({ id: participantId, tokenVersion: 1 }),
      findUserById: async () => user,
    });
    const res = responseStub();
    await middleware(request({ token: "valid-token" }), res, () => {
      assert.fail("inactive accounts and stale tokens must be rejected");
    });
    assert.equal(res.statusCode, 401);
  }
});

test("authorization uses the current database role instead of a stale JWT role", async () => {
	const middleware = createAuthenticateToken({
		verifyJwt: () => ({ id: participantId, role: "host" }),
		findUserById: async () => ({ _id: participantId, role: "participant" }),
	});
	const req = request({ token: "valid-token" });
	const res = responseStub();
	let nextCalled = false;
	await middleware(req, res, () => {
		nextCalled = true;
	});
	assert.equal(nextCalled, true);

	const roleResponse = responseStub();
	requireRole("host")(req, roleResponse, () => assert.fail("participant cannot pass host guard"));
	assert.equal(roleResponse.statusCode, 403);

	const hostReq = { user: { _id: participantId, role: "host" } };
	let hostNextCalled = false;
	requireRole("host")(hostReq, responseStub(), () => {
		hostNextCalled = true;
	});
	assert.equal(hostNextCalled, true);

	const currentHostMiddleware = createAuthenticateToken({
		verifyJwt: () => ({ id: participantId, role: "participant" }),
		findUserById: async () => ({ _id: participantId, role: "host" }),
	});
	const currentHostReq = request({ token: "valid-token" });
	await currentHostMiddleware(currentHostReq, responseStub(), () => {});
	let currentHostAuthorized = false;
	requireRole("host")(currentHostReq, responseStub(), () => {
		currentHostAuthorized = true;
	});
	assert.equal(currentHostAuthorized, true);
});

test("public signup ignores a requested host role and returns an enumeration-safe response", async (t) => {
	let createdUser;
	override(t, User, "findOne", async () => null);
	override(t, User, "create", async (document) => {
		createdUser = document;
		return { ...document, _id: participantId };
	});

	const res = responseStub();
	await invokeRoute(authRouter, "post", "/signup", request({
		body: { email: "new@example.test", password: "passphrase", userType: "host" },
	}), res);

	assert.equal(res.statusCode, 202);
	assert.equal(createdUser.role, "participant");
	assert.equal(res.body.token, undefined);
	assert.equal(res.body.role, undefined);
	assert.match(res.body.message, /continue by logging in/);
});

test("existing and newly created signup addresses receive the same response", async (t) => {
	let lookupCount = 0;
	override(t, User, "findOne", async () => {
		lookupCount += 1;
		return lookupCount === 1 ? null : { _id: participantId, email: "known@example.test" };
	});
	override(t, User, "create", async (document) => ({ ...document, _id: participantId }));

	const created = responseStub();
	await invokeRoute(authRouter, "post", "/signup", request({
		body: { email: "new@example.test", password: "passphrase" },
	}), created);
	const existing = responseStub();
	await invokeRoute(authRouter, "post", "/signup", request({
		body: { email: "known@example.test", password: "passphrase" },
	}), existing);

	assert.equal(existing.statusCode, created.statusCode);
	assert.deepEqual(existing.body, created.body);
});

test("login preserves the database role despite a conflicting client role", async (t) => {
	const passwordHash = await bcrypt.hash("correct-password", 4);
	override(t, User, "findOne", async () => ({
		_id: participantId,
		email: "existing-host@example.test",
		password: passwordHash,
		role: "host",
	}));

	const res = responseStub();
	await invokeRoute(authRouter, "post", "/login", request({
		body: {
			email: "existing-host@example.test",
			password: "correct-password",
			userType: "participant",
		},
	}), res);

	assert.equal(res.statusCode, 200);
	assert.equal(res.body.role, "host");
	assert.equal(res.body.redirect, "/host");
});

test("signup accepts the 72-byte bcrypt boundary and rejects longer new passwords", async (t) => {
	let createdUser;
	override(t, User, "findOne", async () => null);
	override(t, User, "create", async (document) => {
		createdUser = document;
		return { ...document, _id: participantId };
	});

	const accepted = responseStub();
	await invokeRoute(authRouter, "post", "/signup", request({
		body: { email: "boundary@example.test", password: "é".repeat(36) },
	}), accepted);
	assert.equal(accepted.statusCode, 202);
	assert.equal(accepted.body.token, undefined);
	assert.equal(await bcrypt.compare("é".repeat(36), createdUser.password), true);

	const rejected = responseStub();
	await invokeRoute(authRouter, "post", "/signup", request({
		body: { email: "too-long@example.test", password: "é".repeat(37) },
	}), rejected);
	assert.equal(rejected.statusCode, 400);
});

test("login preserves comparison compatibility for existing bcrypt passwords longer than 4096 bytes", async (t) => {
	const legacyPrefix = "x".repeat(72);
	const passwordHash = await bcrypt.hash(legacyPrefix, 4);
	override(t, User, "findOne", async () => ({
		_id: participantId,
		email: "legacy-password@example.test",
		password: passwordHash,
		role: "participant",
	}));

	const res = responseStub();
	await invokeRoute(authRouter, "post", "/login", request({
		body: {
			email: "legacy-password@example.test",
			password: `${legacyPrefix}${"legacy-suffix".repeat(400)}`,
		},
	}), res);
	assert.equal(res.statusCode, 200);
});

test("resource-owner middleware rejects another user's resource", async () => {
	const middleware = requireResourceOwner({
		loadResource: async () => ({ user: otherParticipantId }),
		ownerField: "user",
	});
	const res = responseStub();
	await middleware({ user: { _id: participantId }, params: { id: "resource-id" } }, res,
		() => assert.fail("next must not run"));
	assert.equal(res.statusCode, 403);
});

test("host-only challenge mutations reject participants using the database role", async (t) => {
	override(t, User, "findById", async (id) => ({
		_id: id,
		role: "participant",
	}));

	const res = responseStub();
	await invokeRoute(challengesRouter, "post", "/", request({
		token: signToken(participantId, "host"),
		body: { title: "Not allowed" },
	}), res);

	assert.equal(res.statusCode, 403);
});

test("a host cannot modify a challenge owned by another host", async (t) => {
	let updateFilter;
	override(t, User, "findById", async (id) => ({ _id: id, role: "host" }));
	override(t, Challenge, "findOneAndUpdate", async (filter) => {
		updateFilter = filter;
		return null;
	});

	const res = responseStub();
	await invokeRoute(challengesRouter, "put", "/:id", request({
		token: signToken(participantId, "participant"),
		params: { id: challengeId },
		body: { title: "Not owned" },
	}), res);

	assert.equal(res.statusCode, 404);
	assert.deepEqual(updateFilter, { _id: challengeId, createdBy: participantId });
});

test("a host cannot claim or delete an unowned legacy challenge", async (t) => {
	let updateFilter;
	let deleteFilter;
	override(t, User, "findById", async (id) => ({ _id: id, role: "host" }));
	override(t, Challenge, "findOneAndUpdate", async (filter) => {
		updateFilter = filter;
		return null;
	});
	override(t, Challenge, "findOneAndDelete", async (filter) => {
		deleteFilter = filter;
		return null;
	});

	const updateRes = responseStub();
	await invokeRoute(challengesRouter, "put", "/:id", request({
		token: signToken(participantId, "host"),
		params: { id: challengeId },
		body: { title: "Claim legacy challenge" },
	}), updateRes);
	assert.equal(updateRes.statusCode, 404);
	assert.deepEqual(updateFilter, { _id: challengeId, createdBy: participantId });

	const deleteRes = responseStub();
	await invokeRoute(challengesRouter, "delete", "/:id", request({
		token: signToken(participantId, "host"),
		params: { id: challengeId },
	}), deleteRes);

	assert.equal(deleteRes.statusCode, 404);
	assert.deepEqual(deleteFilter, { _id: challengeId, createdBy: participantId });
});

test("all protected HTTP operations reject unauthenticated requests", async () => {
	const protectedOperations = [
		[challengesRouter, "post", "/"],
		[challengesRouter, "put", "/:id"],
		[challengesRouter, "delete", "/:id"],
		[challengesRouter, "patch", "/reassign-deadlines"],
		[submissionsRouter, "get", "/"],
		[submissionsRouter, "get", "/check"],
		[submissionsRouter, "post", "/"],
		[submissionsRouter, "post", "/:id/grade"],
		[contactRouter, "get", "/"],
		[profileRouter, "post", "/"],
		[profileRouter, "post", "/upload-profile-pic"],
		[profileRouter, "get", "/me"],
	];
	for (const [router, method, path] of protectedOperations) {
		const res = responseStub();
		await invokeRoute(router, method, path, request(), res);
		assert.equal(res.statusCode, 401, `${method.toUpperCase()} ${path} should require authentication`);
	}
});

test("deadline reassignment queries only challenges owned by the host", async (t) => {
	let challengeFilter;
	const ownedChallenges = [{
		_id: challengeId,
		async save() {
			return this;
		},
	}];
	override(t, User, "findById", async (id) => ({ _id: id, role: "host" }));
	override(t, Challenge, "find", (filter) => {
		challengeFilter = filter;
		return { sort: async () => ownedChallenges };
	});

	const res = responseStub();
	await invokeRoute(challengesRouter, "patch", "/reassign-deadlines", request({
		token: signToken(participantId, "participant"),
	}), res);

	assert.deepEqual(challengeFilter, { createdBy: participantId });
	assert.equal(res.statusCode, 200);
});

test("submission listing is scoped to the authenticated participant", async (t) => {
	let findFilter;
	const query = {
		populate() { return this; },
		sort() { return this; },
		limit() { return this; },
		lean: async () => [],
	};
	override(t, User, "findById", async (id) => ({ _id: id, role: "participant" }));
	override(t, Submission, "find", (filter) => {
		findFilter = filter;
		return query;
	});

	const res = responseStub();
	await invokeRoute(submissionsRouter, "get", "/", request({
		token: signToken(participantId, "host"),
	}), res);

	assert.deepEqual(findFilter, { user: participantId });
	assert.equal(res.statusCode, 200);
});

test("hosts can grade submissions only for their own challenges", async (t) => {
	let challengeFilter;
	let submissionFilter;
	override(t, User, "findById", async (id) => ({ _id: id, role: "host" }));
	override(t, Challenge, "distinct", async (field, filter) => {
		assert.equal(field, "_id");
		challengeFilter = filter;
		return [challengeId];
	});
	override(t, Submission, "findOneAndUpdate", async (filter) => {
		submissionFilter = filter;
		return null;
	});

	const res = responseStub();
	await invokeRoute(submissionsRouter, "post", "/:id/grade", request({
		token: signToken(participantId, "host"),
		params: { id: "64b000000000000000000004" },
		body: { score: 90 },
	}), res);

	assert.deepEqual(challengeFilter, { createdBy: participantId });
	assert.deepEqual(submissionFilter, {
		_id: "64b000000000000000000004",
		contest: { $in: [challengeId] },
		status: "Submitted",
	});
	assert.equal(res.statusCode, 404);
});

test("host submission listing is scoped to challenges owned by that host", async (t) => {
	let challengeFilter;
	let submissionFilter;
	const query = {
		populate() { return this; },
		sort() { return this; },
		limit() { return this; },
		lean: async () => [],
	};
	override(t, User, "findById", async (id) => ({ _id: id, role: "host" }));
	override(t, Challenge, "distinct", async (field, filter) => {
		assert.equal(field, "_id");
		challengeFilter = filter;
		return [challengeId];
	});
	override(t, Submission, "find", (filter) => {
		submissionFilter = filter;
		return query;
	});

	const res = responseStub();
	await invokeRoute(submissionsRouter, "get", "/", request({
		token: signToken(participantId, "host"),
	}), res);

	assert.deepEqual(challengeFilter, { createdBy: participantId });
	assert.deepEqual(submissionFilter, { contest: { $in: [challengeId] } });
	assert.equal(res.statusCode, 200);
});

test("submission creation ignores client identity fields", async (t) => {
	let createDocument;
	override(t, User, "findById", async (id) => ({
		_id: id,
		role: "participant",
		username: "database-name",
		email: "participant@example.test",
	}));
	override(t, Challenge, "findById", async () => ({ _id: challengeId }));
	override(t, Submission, "findOne", async () => null);
	override(t, Submission, "create", async (document) => {
		createDocument = document;
		return document;
	});

	const res = responseStub();
	await invokeRoute(submissionsRouter, "post", "/", request({
		token: signToken(participantId, "participant"),
		body: {
			contestId: challengeId,
			userId: otherParticipantId,
			username: "forged-name",
			email: "forged@example.test",
			htmlCode: "<p>sample</p>",
		},
	}), res);

	assert.equal(res.statusCode, 201);
	assert.equal(String(createDocument.user), participantId);
	assert.equal(createDocument.username, "database-name");
	assert.equal(createDocument.evaluated, false);
	assert.equal(createDocument.score, null);
});

test("participant cannot grade submissions and unauthenticated contact listing is rejected", async (t) => {
	let gradeCalls = 0;
	override(t, User, "findById", async (id) => ({ _id: id, role: "participant" }));
	override(t, Submission, "findByIdAndUpdate", async () => {
		gradeCalls += 1;
		return null;
	});

	const gradeResponse = responseStub();
	await invokeRoute(submissionsRouter, "post", "/:id/grade", request({
		token: signToken(participantId, "host"),
		params: { id: "submission-id" },
		body: { score: 100 },
	}), gradeResponse);
	assert.equal(gradeResponse.statusCode, 403);
	assert.equal(gradeCalls, 0);

	const contactResponse = responseStub();
	await invokeRoute(contactRouter, "get", "/", request(), contactResponse);
	assert.equal(contactResponse.statusCode, 401);
});

test("public profile lookup excludes private profiles", async (t) => {
	let profileFilter;
	const query = {
		populate() {
			return Promise.resolve(null);
		},
	};
	override(t, Profile, "findOne", (filter) => {
		profileFilter = filter;
		return query;
	});

	const res = responseStub();
	await invokeRoute(profileRouter, "get", "/:userId", request({
		params: { userId: participantId },
	}), res);

	assert.deepEqual(profileFilter, { userId: participantId, privateAccount: false });
	assert.equal(res.statusCode, 404);
});

test("a competing finalization returning no updated document is never reported as success", async (t) => {
  override(t, User, "findById", async (id) => ({ _id: id, role: "participant", username: "participant" }));
  override(t, Challenge, "findById", async () => ({ _id: challengeId }));
  override(t, Submission, "findOne", async () => ({ _id: "64b000000000000000000004", status: "Draft" }));
  override(t, Submission, "findOneAndUpdate", async (filter) => {
    assert.equal(filter.status, "Draft");
    return null;
  });
  const res = responseStub();
  await invokeRoute(submissionsRouter, "post", "/", request({
    token: signToken(participantId, "participant"),
    body: { contestId: challengeId, htmlCode: "<p>sample</p>" },
  }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /already submitted/i);
});

test("a concurrent unique-key collision yields a retryable submission conflict", async (t) => {
  override(t, User, "findById", async (id) => ({ _id: id, role: "participant", username: "participant" }));
  override(t, Challenge, "findById", async () => ({ _id: challengeId }));
  override(t, Submission, "findOne", async () => null);
  override(t, Submission, "create", async () => { throw Object.assign(new Error("duplicate"), { code: 11000 }); });
  const res = responseStub();
  await invokeRoute(submissionsRouter, "post", "/", request({
    token: signToken(participantId, "participant"),
    body: { contestId: challengeId, htmlCode: "<p>sample</p>" },
  }), res);
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /concurrently/i);
});

test("public standings only query finalized and evaluated submissions", async (t) => {
  const query = {
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    limit() { return this; },
    lean: async () => [],
  };
  override(t, Submission, "find", (filter) => {
    assert.deepEqual(filter, { evaluated: true, status: "Submitted" });
    return query;
  });
  const res = responseStub();
  await invokeRoute(leaderboardRouter, "get", "/", request(), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.data, []);
});

test("snapshot submission preserves order, empty primary files and legacy mirrors", async t => {
  override(t, User, "findById", async id => ({ _id: id, role: "participant" }));
  override(t, Challenge, "findById", async () => ({ _id: challengeId }));
  override(t, Submission, "findOne", async () => null);
  override(t, Submission, "create", async document => new Submission(document).toObject());
  const sourceFiles = [
    { filename: "other.html", content: "secondary" },
    { filename: "index.html", content: "" },
    { filename: "styles.css", content: "body{}" },
    { filename: "script.js", content: "start()" },
    { filename: "additional.js", content: "finish()" },
  ];
  const res = responseStub();
  await invokeRoute(submissionsRouter, "post", "/", request({
    token: signToken(participantId, "participant"), body: { contestId: challengeId, sourceFiles },
  }), res);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.body.data.sourceFiles, sourceFiles);
  assert.equal(res.body.data.htmlCode, "");
  assert.equal(res.body.data.cssCode, "body{}");
  assert.equal(res.body.data.jsCode, "start()");
});

test("malformed snapshots and ambiguous primary sources are rejected before writes", async t => {
  override(t, User, "findById", async id => ({ _id: id, role: "participant" }));
  const file = { filename: "index.html", content: "" };
  for (const sourceFiles of [[], "[]", [file, file], [null], [{ ...file, filename: "../bad.js" }],
    [{ ...file, filename: "a\nb.js" }], [{ ...file, content: 1 }], [{ ...file, score: 100 }],
    [{ ...file, content: "x".repeat(100001) }], Array.from({length:21}, (_,i) => ({...file, filename:i+".js"})),
    Array.from({length:6}, (_,i) => ({ filename:i+".js", content:"界".repeat(100000) })), [file]]) {
    const res = responseStub();
    const body = { contestId: challengeId, sourceFiles };
    if (sourceFiles.length === 1 && sourceFiles[0] === file) body.htmlCode = "conflict";
    await invokeRoute(submissionsRouter, "post", "/", request({
      token: signToken(participantId, "participant"), body,
    }), res);
    assert.equal(res.statusCode, 400);
  }
});

test("file review requires a host and is scoped to finalized work on owned challenges", async t => {
  let role = "participant";
  override(t, User, "findById", async id => ({ _id: id, role }));
  override(t, Challenge, "distinct", async (field, filter) => {
    assert.deepEqual(filter, { createdBy: participantId });
    return [challengeId];
  });
  const id = "64b000000000000000000004";
  override(t, Submission, "findOne", async filter => {
    assert.deepEqual(filter, { _id: id, contest: { $in: [challengeId] }, status: "Submitted" });
    return null;
  });
  for (role of ["participant", "host"]) {
    const res = responseStub();
    await invokeRoute(submissionsRouter, "get", "/:id/files", request({
      token: signToken(participantId, role), params: { id },
    }), res);
    assert.equal(res.statusCode, role === "participant" ? 403 : 404);
  }
});

test("records missing an explicit status cannot be finalized over HTTP", async t => {
  override(t, User, "findById", async id => ({ _id: id, role: "participant" }));
  override(t, Challenge, "findById", async () => ({ _id: challengeId }));
  override(t, Submission, "findOne", async (_, projection, options) => {
    assert.equal(options.lean, true);
    return { _id: "64b000000000000000000004" };
  });
  const res = responseStub();
  await invokeRoute(submissionsRouter, "post", "/", request({
    token: signToken(participantId, "participant"), body: { contestId: challengeId },
  }), res);
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /unknown/);
});

test("draft recovery only serves the authenticated participant and fails closed on unknown status", async t => {
  let role = "participant";
  let row = null;
  const sourceFiles = [{ filename: "extra.js", content: "" }];
  override(t, User, "findById", async id => ({ _id: id, role }));
  override(t, Submission, "findOne", async (filter, projection, options) => {
    assert.deepEqual(filter, { user: participantId, contest: challengeId });
    assert.equal(projection._id, 0);
    assert.equal(options.lean, true);
    return row;
  });
  async function read() {
    const res = responseStub();
    res.set = (key, value) => { res[key] = value; };
    await invokeRoute(submissionsRouter, "get", "/draft/:contestId", request({
      token: signToken(participantId, role), params: { contestId: challengeId },
    }), res);
    return res;
  }
  assert.equal((await read()).body.data, null);
  row = { status: "Draft", sourceFiles, htmlCode: "mirror" };
  const response = await read();
  assert.equal(response["Cache-Control"], "no-store");
  assert.deepEqual(response.body.data, { sourceFiles });
  row = { sourceFiles };
  assert.equal((await read()).statusCode, 409);
  row.status = "Submitted";
  assert.equal((await read()).statusCode, 409);
  role = "host";
  assert.equal((await read()).statusCode, 403);
});

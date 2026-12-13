import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";
import { createUnifiedServer } from "../src/appServer.js";
import { createConfig } from "../src/config.js";
import { createAuthenticateSession } from "../src/middleware/auth.js";
import { createSessionCookieUtilities, parseCookieHeader } from "../src/security/sessionCookies.js";
import { createSessionJwtService } from "../src/security/jwt.js";
import { createSessionService, hashSessionId } from "../src/security/sessionService.js";
import { assertIsolatedSessionMongoTarget } from "./sessionIntegrationTarget.js";
import { createCsrfUtilities, validateRequestOrigin } from "../src/security/csrf.js";

const userId = "64b000000000000000000001";

function createMemoryFixture({ sessionIds } = {}) {
	const nowState = { value: new Date() };
	const user = { _id: userId, role: "participant" };
	const users = new Map([[userId, user]]);
	const records = new Map();
	let nextSessionId = 0;
	const createSessionId = sessionIds
		? () => sessionIds.shift()
		: () => Buffer.alloc(32, ++nextSessionId).toString("base64url");
	const sessionModel = {
		async create(document) {
			if (records.has(document.sessionIdHash)) {
				throw Object.assign(new Error("Duplicate session identifier"), { code: 11000 });
			}
			const record = { ...document, user: String(document.user) };
			records.set(record.sessionIdHash, record);
			return record;
		},
		async findOne(filter) {
			return records.get(filter.sessionIdHash) || null;
		},
		async findOneAndUpdate(filter, update) {
			const record = records.get(filter.sessionIdHash);
			if (
				!record ||
				record.user !== String(filter.user) ||
				record.revokedAt !== filter.revokedAt
			) {
				return null;
			}
			record.revokedAt = update.$set.revokedAt;
			return record;
		},
	};
	const userModel = {
		async findById(id) {
			return users.get(String(id)) || null;
		},
	};
	const tokenService = createSessionJwtService(randomBytes(32).toString("base64url"));
	const service = createSessionService({
		sessionModel,
		userModel,
		tokenService,
		ttlSeconds: 3600,
		now: () => new Date(nowState.value),
		createSessionId,
	});

	return { service, nowState, user, users, records, tokenService };
}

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
	};
}

function cookieConfig(overrides = {}) {
	return {
		nodeEnv: "production",
		isProduction: true,
		sessionTtlSeconds: 86400,
		allowInsecureDevelopmentCookies: false,
		...overrides,
	};
}

test("session creation persists only a one-way session identifier hash", async () => {
	const fixture = createMemoryFixture();
	const { token, session } = await fixture.service.createSession(userId);
	const claims = fixture.tokenService.verify(token);

	assert.equal(claims.sub, userId);
	assert.equal(claims.purpose, "session");
	assert.equal(session.sessionIdHash, hashSessionId(claims.jti));
	assert.equal(session.user, userId);
	assert.equal(session.createdAt.toISOString(), fixture.nowState.value.toISOString());
	assert.equal(session.expiresAt.getTime() - session.createdAt.getTime(), 3600 * 1000);
	assert.equal(Object.hasOwn(session, "token"), false);
	assert.equal(Object.hasOwn(session, "sessionId"), false);
});

test("session lookup verifies signature, claims, expiry, revocation, and live user", async () => {
	const fixture = createMemoryFixture();
	const { token } = await fixture.service.createSession(userId);
	const result = await fixture.service.lookupSession(token);
	assert.equal(result.user, fixture.user);

	assert.equal(await fixture.service.lookupSession("malformed"), null);
	assert.equal(await fixture.service.lookupSession(`${token.slice(0, -1)}x`), null);

	const claims = fixture.tokenService.verify(token);
	const expiredToken = fixture.tokenService.sign({
		userId,
		sessionId: claims.jti,
		issuedAt: new Date(fixture.nowState.value.getTime() - 3000),
		expiresAt: new Date(fixture.nowState.value.getTime() - 1000),
	});
	assert.equal(await fixture.service.lookupSession(expiredToken), null);

	const record = fixture.records.get(hashSessionId(claims.jti));
	record.expiresAt = new Date(fixture.nowState.value.getTime() - 1);
	assert.equal(await fixture.service.lookupSession(token), null);
});

test("session lookup rejects revoked sessions and sessions for deleted users", async () => {
	const fixture = createMemoryFixture();
	const revoked = await fixture.service.createSession(userId);
	assert.equal(await fixture.service.revokeSession(revoked.token), true);
	assert.equal((await fixture.service.lookupSession(revoked.token)), null);
	assert.equal(await fixture.service.revokeSession(revoked.token), false);

	const deletedUserId = "64b000000000000000000002";
	const secondFixture = createMemoryFixture();
	secondFixture.users.set(deletedUserId, { _id: deletedUserId, role: "participant" });
	const deletedUserSession = await secondFixture.service.createSession(deletedUserId);
	secondFixture.users.delete(deletedUserId);
	assert.equal(await secondFixture.service.lookupSession(deletedUserSession.token), null);
});

test("session identifiers are unique and duplicate collisions are retried", async () => {
	const collisionId = Buffer.alloc(32, 7).toString("base64url");
	const uniqueId = Buffer.alloc(32, 8).toString("base64url");
	const fixture = createMemoryFixture({ sessionIds: [collisionId, collisionId, uniqueId] });
	const first = await fixture.service.createSession(userId);
	const second = await fixture.service.createSession(userId);
	const firstId = fixture.tokenService.verify(first.token).jti;
	const secondId = fixture.tokenService.verify(second.token).jti;

	assert.notEqual(firstId, secondId);
	assert.equal(fixture.records.size, 2);
});

test("session creation rejects missing users and out-of-range lifetime settings", async () => {
	const fixture = createMemoryFixture();
	await assert.rejects(
		() => fixture.service.createSession("64b000000000000000000099"),
		{ code: "SESSION_USER_NOT_FOUND" },
	);

	assert.throws(
		() => createSessionService({
			tokenService: fixture.tokenService,
			ttlSeconds: 604801,
		}),
		/Session lifetime/,
	);
});

test("session token verification enforces signing algorithm, issuer, and audience", async () => {
	const fixture = createMemoryFixture();
	const { token } = await fixture.service.createSession(userId);
	const decoded = jwt.decode(token);
	const wrongIssuer = jwt.sign(
		{ purpose: "session" },
		randomBytes(32),
		{
			algorithm: "HS256",
			subject: userId,
			jwtid: decoded.jti,
			issuer: "wrong-issuer",
			audience: "codeclash-web-session",
			expiresIn: 60,
		},
	);
	assert.equal(await fixture.service.lookupSession(wrongIssuer), null);

	const wrongAudience = jwt.sign(
		{ purpose: "session" },
		randomBytes(32),
		{
			algorithm: "HS256",
			subject: userId,
			jwtid: decoded.jti,
			issuer: "codeclash-api",
			audience: "wrong-audience",
			expiresIn: 60,
		},
	);
	assert.equal(await fixture.service.lookupSession(wrongAudience), null);

	const wrongAlgorithm = jwt.sign(
		{ purpose: "session" },
		randomBytes(32),
		{
			algorithm: "HS384",
			subject: userId,
			jwtid: decoded.jti,
			issuer: "codeclash-api",
			audience: "codeclash-web-session",
			expiresIn: 60,
		},
	);
	assert.equal(await fixture.service.lookupSession(wrongAlgorithm), null);
});

test("production session cookies use bounded host-only Secure attributes", () => {
	const cookies = createSessionCookieUtilities(cookieConfig());
	const res = {
		headers: [],
		append(name, value) {
			this.headers.push([name, value]);
		},
	};
	const issuedAt = new Date("2026-01-01T00:00:00.000Z");
	cookies.issue(res, "eyJhbGciOiJIUzI1NiJ9.payload.signature", {
		maxAgeSeconds: 600,
		now: issuedAt,
	});

	const [headerName, value] = res.headers[0];
	assert.equal(headerName, "Set-Cookie");
	assert.match(value, /^__Host-codeclash_session=/);
	assert.match(value, /; Max-Age=600;/);
	assert.match(value, /; Expires=Thu, 01 Jan 2026 00:10:00 GMT;/);
	assert.match(value, /; Path=\//);
	assert.match(value, /; HttpOnly/);
	assert.match(value, /; SameSite=Lax/);
	assert.match(value, /; Secure/);
	assert.doesNotMatch(value, /; Domain=/i);
	assert.throws(
		() => cookies.serialize("valid.token.signature", { maxAgeSeconds: 86401 }),
		/Cookie lifetime/,
	);

	const request = { headers: { cookie: `other=value; ${value.split(";")[0]}` } };
	assert.equal(cookies.read(request), "eyJhbGciOiJIUzI1NiJ9.payload.signature");
});

test("development HTTP cookies require the explicit opt-in and retain safe attributes", () => {
	const secureDefault = createSessionCookieUtilities(cookieConfig({
		nodeEnv: "development",
		isProduction: false,
	}));
	assert.match(secureDefault.serialize("valid.token.signature"), /; Secure/);

	const insecureDevelopment = createSessionCookieUtilities(cookieConfig({
		nodeEnv: "development",
		isProduction: false,
		allowInsecureDevelopmentCookies: true,
	}));
	const cookie = insecureDevelopment.serialize("valid.token.signature");
	assert.match(cookie, /^codeclash_session=/);
	assert.match(cookie, /; HttpOnly/);
	assert.match(cookie, /; SameSite=Lax/);
	assert.match(cookie, /; Path=\//);
	assert.doesNotMatch(cookie, /; Secure/);
	assert.doesNotMatch(cookie, /; Domain=/i);
});

test("cookie clearing preserves security attributes and parsing rejects duplicates", () => {
	const cookies = createSessionCookieUtilities(cookieConfig());
	const res = {
		value: "",
		append(name, value) {
			assert.equal(name, "Set-Cookie");
			this.value = value;
		},
	};
	cookies.clear(res);

	assert.match(res.value, /^__Host-codeclash_session=;/);
	assert.match(res.value, /; Max-Age=0;/);
	assert.match(res.value, /; Expires=Thu, 01 Jan 1970 00:00:00 GMT;/);
	assert.match(res.value, /; Path=\//);
	assert.match(res.value, /; HttpOnly/);
	assert.match(res.value, /; SameSite=Lax/);
	assert.match(res.value, /; Secure/);
	assert.throws(
		() => parseCookieHeader("session=first; session=second"),
		/Duplicate cookie/,
	);
	assert.throws(
		() => parseCookieHeader("session=%not-encoded"),
		/URI malformed/,
	);
});

test("session cookie configuration rejects unsafe or malformed values", () => {
	const productionConfig = {
		NODE_ENV: "production",
		MONGO_URI: "mongodb+srv://cluster.mongodb.net/codeclash",
		JWT_SECRET: randomBytes(32).toString("base64url"),
		CORS_ORIGINS: "https://frontend.example.test",
	};

	for (const value of ["0", "604801", "1.5", "invalid"]) {
		assert.throws(
			() => createConfig({ ...productionConfig, SESSION_TTL_SECONDS: value }),
			/SESSION_TTL_SECONDS/,
		);
	}
	assert.throws(
		() => createConfig({
			...productionConfig,
			SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT: "true",
		}),
		/SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT/,
	);
	assert.throws(
		() => createConfig({
			NODE_ENV: "development",
			SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT: "yes",
		}),
		/SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT/,
	);
	assert.throws(
		() => createSessionCookieUtilities(cookieConfig({
			allowInsecureDevelopmentCookies: true,
		})),
		/always use Secure/,
	);
});

test("CSRF tokens are signed, context-bound, expiring, and origin-checked", () => {
	const secret = randomBytes(32).toString("base64url");
	const csrf = createCsrfUtilities(secret, { ttlSeconds: 60 });
	const context = "a".repeat(64);
	const token = csrf.sign(context, Date.now());

	assert.equal(csrf.verify(token, context), true);
	assert.equal(csrf.verify(token, "b".repeat(64)), false);
	assert.equal(csrf.verify(token, context, Date.now() + 61_000), false);
	assert.equal(validateRequestOrigin(
		{ headers: { origin: "https://app.example.test" } },
		["https://app.example.test"],
	), true);
	assert.equal(validateRequestOrigin(
		{ headers: { origin: "https://evil.example.test" } },
		["https://app.example.test"],
	), false);
	assert.equal(validateRequestOrigin(
		{ headers: {} },
		["https://app.example.test"],
	), false);
});

test("session integration target rejects shared and production database URIs", () => {
	assert.doesNotThrow(() => assertIsolatedSessionMongoTarget(
		"mongodb://127.0.0.1:27018/?replicaSet=rs0",
	));
	for (const uri of [
		"mongodb://127.0.0.1:27017/codeclash?replicaSet=rs0",
		"mongodb+srv://cluster.mongodb.net/codeclash",
		"mongodb://127.0.0.1:27018/shared?replicaSet=rs0",
		"mongodb://user:pass@127.0.0.1:27018/?replicaSet=rs0",
	]) {
		assert.throws(() => assertIsolatedSessionMongoTarget(uri), /disposable/);
	}
});

test("prepared session middleware authenticates only safe methods absent CSRF validation", async () => {
	const user = { _id: userId, role: "participant" };
	let lookupCount = 0;
	const middleware = createAuthenticateSession({
		readSessionToken: () => "valid.token.signature",
		lookupSession: async () => {
			lookupCount += 1;
			return { session: { _id: "session-id" }, user };
		},
	});

	const unsafeResponse = responseStub();
	await middleware({ method: "POST" }, unsafeResponse, () => assert.fail("CSRF-blocked request must not continue"));
	assert.equal(unsafeResponse.statusCode, 403);
	assert.equal(lookupCount, 0);

	const safeRequest = { method: "GET" };
	let nextCalled = false;
	await middleware(safeRequest, responseStub(), () => {
		nextCalled = true;
	});
	assert.equal(nextCalled, true);
	assert.equal(safeRequest.user, user);
	assert.equal(safeRequest.authSession._id, "session-id");

	const csrfValidatedRequest = { method: "POST", csrfValidated: true };
	await middleware(csrfValidatedRequest, responseStub(), () => {});
	assert.equal(lookupCount, 1);
});

test("cookie sessions are not active on existing protected API routes", async (t) => {
	const unified = createUnifiedServer({
		config: { corsOrigins: [], productArenaEnabled: false },
	});
	await new Promise((resolve) => unified.server.listen(0, "127.0.0.1", resolve));
	t.after(async () => {
		unified.io.disconnectSockets(true);
		await new Promise((resolve) => unified.io.close(() => resolve()));
	});

	const address = unified.server.address();
	const baseUrl = `http://127.0.0.1:${address.port}`;
	const headers = { Cookie: "__Host-codeclash_session=not-a-bearer-token" };
	const currentUserResponse = await fetch(`${baseUrl}/api/profile/me`, { headers });
	assert.equal(currentUserResponse.status, 401);

	const mutationResponse = await fetch(`${baseUrl}/api/challenges`, {
		method: "POST",
		headers: { ...headers, "Content-Type": "application/json" },
		body: JSON.stringify({ title: "Cookie-only request" }),
	});
	assert.equal(mutationResponse.status, 401);
});

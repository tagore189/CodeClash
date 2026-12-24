import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
	consumeOAuthTransactionRecord,
	createOAuthBindingCookie,
	findOrCreateOAuthUser,
	generateOAuthSecret,
	hashOAuthSecret,
	isValidOAuthSecret,
	OAUTH_TRANSACTION_TTL_SECONDS,
	parseCookies,
	timingSafeHexEqual,
} from "../src/security/oauth.js";
import OAuthTransaction from "../src/models/OAuthTransaction.js";
import User from "../src/models/User.js";
import Session from "../src/models/Session.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = generateOAuthSecret();
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.GOOGLE_CLIENT_ID = "mock.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "mock-google-secret";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:5173/auth/google/callback";
process.env.GITHUB_CLIENT_ID = "mock-github-client";
process.env.GITHUB_CLIENT_SECRET = "mock-github-secret";
process.env.GITHUB_REDIRECT_URI = "http://localhost:5173/auth/github/callback";

const [{ default: authRouter }, { OAuth2Client }] = await Promise.all([
	import("../src/routes/auth.js"),
	import("google-auth-library"),
]);

test("OAuth secrets are high entropy, valid, and hashed without plaintext", () => {
	const first = generateOAuthSecret();
	const second = generateOAuthSecret();
	assert.notEqual(first, second);
	assert.equal(isValidOAuthSecret(first), true);
	assert.equal(hashOAuthSecret(first).length, 64);
	assert.equal(hashOAuthSecret(first), hashOAuthSecret(first));
	assert.notEqual(hashOAuthSecret(first), first);
});

test("browser binding compares hashes with constant-time equality", () => {
	const binding = generateOAuthSecret();
	const bindingHash = hashOAuthSecret(binding);
	assert.equal(timingSafeHexEqual(bindingHash, hashOAuthSecret(binding)), true);
	assert.equal(timingSafeHexEqual(bindingHash, hashOAuthSecret(generateOAuthSecret())), false);
});

test("cookie parsing does not expose malformed values", () => {
	assert.equal(parseCookies("oauth_google_binding=%ZZ").get("oauth_google_binding"), "%ZZ");
	assert.equal(parseCookies("oauth_google_binding=abc; other=x").get("oauth_google_binding"), "abc");
});

function transactionRecord({ provider = "google", state, bindingSecret, expiresAt } = {}) {
	return {
		stateHash: hashOAuthSecret(state),
		provider,
		browserBindingHash: hashOAuthSecret(bindingSecret),
		expiresAt: expiresAt || new Date(Date.now() + 60_000),
	};
}

function mockTransactionModel(initialRecord) {
	let record = initialRecord;
	const queries = [];
	return {
		queries,
		get record() {
			return record;
		},
		async findOneAndDelete(filter) {
			queries.push(filter);
			if (
				!record ||
				record.stateHash !== filter.stateHash ||
				record.provider !== filter.provider ||
				record.browserBindingHash !== filter.browserBindingHash ||
				record.expiresAt <= filter.expiresAt.$gt
			) {
				return null;
			}
			const consumed = record;
			record = null;
			return consumed;
		},
	};
}

test("valid OAuth transactions are consumed once with all checks in the atomic query", async () => {
	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();
	const model = mockTransactionModel(transactionRecord({ state, bindingSecret }));
	const transaction = await consumeOAuthTransactionRecord(model, {
		provider: "google",
		state,
		bindingSecret,
	});

	assert.equal(transaction.provider, "google");
	assert.equal(model.record, null);
	assert.equal(model.queries.length, 1);
	assert.equal(model.queries[0].stateHash, hashOAuthSecret(state));
	assert.equal(model.queries[0].provider, "google");
	assert.equal(model.queries[0].browserBindingHash, hashOAuthSecret(bindingSecret));
	assert.ok(model.queries[0].expiresAt.$gt instanceof Date);
	assert.equal(
		await consumeOAuthTransactionRecord(model, { provider: "google", state, bindingSecret }),
		null,
	);
});

test("invalid state, binding, provider, and expiry cannot consume a transaction", async (t) => {
	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();

	await t.test("missing and malformed state", async () => {
		const model = mockTransactionModel(transactionRecord({ state, bindingSecret }));
		assert.equal(await consumeOAuthTransactionRecord(model, {
			provider: "google",
			state: null,
			bindingSecret,
		}), null);
		assert.equal(model.queries.length, 0);
		assert.ok(model.record);
	});

	await t.test("state mismatch", async () => {
		const model = mockTransactionModel(transactionRecord({ state, bindingSecret }));
		assert.equal(await consumeOAuthTransactionRecord(model, {
			provider: "google",
			state: generateOAuthSecret(),
			bindingSecret,
		}), null);
		assert.ok(model.record);
	});

	await t.test("browser-binding mismatch", async () => {
		const model = mockTransactionModel(transactionRecord({ state, bindingSecret }));
		assert.equal(await consumeOAuthTransactionRecord(model, {
			provider: "google",
			state,
			bindingSecret: generateOAuthSecret(),
		}), null);
		assert.ok(model.record);
		assert.equal(model.queries[0].browserBindingHash === hashOAuthSecret(bindingSecret), false);
	});

	await t.test("provider mismatch", async () => {
		const model = mockTransactionModel(transactionRecord({ state, bindingSecret }));
		assert.equal(await consumeOAuthTransactionRecord(model, {
			provider: "github",
			state,
			bindingSecret,
		}), null);
		assert.ok(model.record);
		assert.equal(model.queries[0].provider, "github");
	});

	await t.test("expired transaction", async () => {
		const now = Date.now();
		const model = mockTransactionModel(transactionRecord({
			state,
			bindingSecret,
			expiresAt: new Date(now - 1),
		}));
		assert.equal(await consumeOAuthTransactionRecord(model, {
			provider: "google",
			state,
			bindingSecret,
			now,
		}), null);
		assert.ok(model.record);
	});
});

test("concurrent callback attempts can consume only one transaction", async () => {
	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();
	const model = mockTransactionModel(transactionRecord({ state, bindingSecret }));
	const attempts = await Promise.all([
		consumeOAuthTransactionRecord(model, { provider: "google", state, bindingSecret }),
		consumeOAuthTransactionRecord(model, { provider: "google", state, bindingSecret }),
	]);

	assert.equal(attempts.filter(Boolean).length, 1);
});

test("OAuth binding cookies have matched callback paths and security attributes", () => {
	const value = generateOAuthSecret();
	const google = createOAuthBindingCookie("google", value, { secure: true });
	const github = createOAuthBindingCookie("github", value, { secure: true });
	const cleared = createOAuthBindingCookie("google", "", { secure: true, clear: true });

	assert.match(google, /oauth_google_binding=/);
	assert.match(google, /Path=\/api\/auth\/google\/callback/);
	assert.match(google, /HttpOnly/);
	assert.match(google, /SameSite=Lax/);
	assert.match(google, new RegExp(`Max-Age=${OAUTH_TRANSACTION_TTL_SECONDS}`));
	assert.match(google, /Secure/);
	assert.match(github, /oauth_github_binding=/);
	assert.match(github, /Path=\/api\/auth\/github\/callback/);
	assert.match(cleared, /Path=\/api\/auth\/google\/callback/);
	assert.match(cleared, /HttpOnly/);
	assert.match(cleared, /SameSite=Lax/);
	assert.match(cleared, /Max-Age=0/);
	assert.match(cleared, /Secure/);
	assert.doesNotMatch(cleared, /Domain=/);
});

test("OAuth users are looked up only by provider ID and new accounts are participants", async (t) => {
	await t.test("existing provider-linked role remains unchanged", async () => {
		const host = { _id: "host-id", role: "host" };
		const queries = [];
		const User = {
			async findOne(query) {
				queries.push(query);
				return host;
			},
			async create() {
				assert.fail("Existing provider-linked user must not be recreated");
			},
		};
		const result = await findOrCreateOAuthUser(User, {
			provider: "google",
			providerId: "google-id",
			email: "user@example.test",
		});
		assert.equal(result.role, "host");
		assert.deepEqual(queries, [{ googleId: "google-id" }]);
	});

	await t.test("new account gets participant role without email lookup", async () => {
		const queries = [];
		let created;
		const User = {
			async findOne(query) {
				queries.push(query);
				return null;
			},
			async create(document) {
				created = document;
				return document;
			},
		};
		await findOrCreateOAuthUser(User, {
			provider: "github",
			providerId: 123,
			email: "user@example.test",
			fullName: "Participant",
		});
		assert.deepEqual(queries, [{ githubId: "123" }]);
		assert.equal(created.role, "participant");
	});

	await t.test("email collision does not link an unlinked local account", async () => {
		const queries = [];
		const User = {
			async findOne(query) {
				queries.push(query);
				return null;
			},
			async create() {
				throw new Error("duplicate email");
			},
		};
		await assert.rejects(findOrCreateOAuthUser(User, {
			provider: "google",
			providerId: "new-google-id",
			email: "existing@example.test",
		}), /duplicate email/);
		assert.deepEqual(queries, [{ googleId: "new-google-id" }]);
	});
});

test("OAuth callback errors clear cookies and cannot reach account creation", async () => {
	const authSource = await readFile(new URL("../src/routes/auth.js", import.meta.url), "utf8");
	const appSource = await readFile(new URL("../../../linking/CodeClash/src/App.jsx", import.meta.url), "utf8");
	const googleSource = await readFile(new URL("../../../linking/CodeClash/src/components/GoogleCallback.jsx", import.meta.url), "utf8");
	const githubSource = await readFile(new URL("../../../linking/CodeClash/src/components/GitHubCallback.jsx", import.meta.url), "utf8");
	const loginSource = await readFile(new URL("../../../linking/CodeClash/src/components/Login.jsx", import.meta.url), "utf8");
	const serverSource = await readFile(new URL("../src/server.js", import.meta.url), "utf8");
	const oauthSource = await readFile(new URL("../src/security/oauth.js", import.meta.url), "utf8");

	assert.match(oauthSource, /findOneAndDelete/);
	assert.doesNotMatch(authSource, /req\.headers\.(origin|referer|host)/);
	assert.doesNotMatch(authSource, /\$or:\s*\[\s*\{\s*email/);
	assert.match(authSource, /config\.googleOAuth\.redirectUri/);
	assert.match(authSource, /config\.githubOAuth\.redirectUri/);
	assert.match(authSource, /clearBindingCookie\(res, "google"\)/);
	assert.match(authSource, /clearBindingCookie\(res, "github"\)/);
	assert.match(authSource, /providerError === true/);
	for (const provider of ["google", "github"]) {
		const callbackStart = authSource.indexOf(`router.post("/${provider}/callback"`);
		const callbackEnd = authSource.indexOf("\n});", callbackStart);
		const callback = authSource.slice(callbackStart, callbackEnd);
		assert.ok(callback.indexOf("if (consumed.error) return consumed.error;") <
			callback.indexOf("findOrCreateOAuthUser"));
	}
	assert.match(appSource, /\/auth\/google\/callback/);
	assert.match(appSource, /\/auth\/github\/callback/);
	assert.match(googleSource, /credentials:\s*["']include["']/);
	assert.match(githubSource, /credentials:\s*["']include["']/);
	assert.match(googleSource, /replaceState/);
	assert.match(githubSource, /replaceState/);
	assert.match(googleSource, /providerError:\s*Boolean\(providerError\)/);
	assert.match(githubSource, /providerError:\s*Boolean\(providerError\)/);
	assert.match(oauthSource, /role:\s*["']participant["']/);
	assert.doesNotMatch(loginSource, /auth\/google\?userType|auth\/github\?userType/);
	assert.match(serverSource, /OAuthTransaction\.createIndexes\(\)/);
	assert.doesNotMatch(serverSource, /OAuthTransaction\.syncIndexes\(\)/);
});

function getPostHandler(router, path) {
	const routeLayer = router.stack.find((layer) => layer.route?.path === path);
	assert.ok(routeLayer, `Expected POST callback route ${path}`);
	return routeLayer.route.stack.find((layer) => layer.method === "post").handle;
}

function mockResponse() {
	return {
		statusCode: 200,
		body: undefined,
		headers: [],
		status(code) {
			this.statusCode = code;
			return this;
		},
		json(body) {
			this.body = body;
			return this;
		},
		append(name, value) {
			this.headers.push([name, value]);
			return this;
		},
	};
}

test("Google callback clears cookie and never creates an account for invalid state", async (t) => {
	const originalCreate = User.create;
	let createCount = 0;
	User.create = async () => {
		createCount += 1;
		throw new Error("Unexpected user creation");
	};
	t.after(() => {
		User.create = originalCreate;
	});

	const res = mockResponse();
	await getPostHandler(authRouter, "/google/callback")({
		body: { code: "mock-code", state: "malformed", userType: "host" },
		headers: {},
	}, res);

	assert.equal(res.statusCode, 400);
	assert.equal(createCount, 0);
	assert.match(res.headers[0][1], /oauth_google_binding=/);
	assert.match(res.headers[0][1], /Path=\/api\/auth\/google\/callback/);
	assert.match(res.headers[0][1], /Max-Age=0/);
});

test("Google provider denial consumes valid state, clears cookie, and cannot create an account", async (t) => {
	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();
	const originalDelete = OAuthTransaction.findOneAndDelete;
	const originalFindOne = User.findOne;
	const originalCreate = User.create;
	let userLookupCount = 0;
	OAuthTransaction.findOneAndDelete = async () => ({
		provider: "google",
		browserBindingHash: hashOAuthSecret(bindingSecret),
		expiresAt: new Date(Date.now() + 60_000),
	});
	User.findOne = async () => {
		userLookupCount += 1;
		throw new Error("Unexpected user lookup");
	};
	User.create = async () => {
		userLookupCount += 1;
		throw new Error("Unexpected user creation");
	};
	t.after(() => {
		OAuthTransaction.findOneAndDelete = originalDelete;
		User.findOne = originalFindOne;
		User.create = originalCreate;
	});

	const res = mockResponse();
	await getPostHandler(authRouter, "/google/callback")({
		body: { state, providerError: true },
		headers: { cookie: `oauth_google_binding=${bindingSecret}` },
	}, res);

	assert.equal(res.statusCode, 400);
	assert.equal(userLookupCount, 0);
	assert.match(res.headers[0][1], /Max-Age=0/);
});

test("Google callback ignores client role and creates only participant after valid state and identity", async (t) => {
	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();
	const originalDelete = OAuthTransaction.findOneAndDelete;
	const originalGetToken = OAuth2Client.prototype.getToken;
	const originalVerifyIdToken = OAuth2Client.prototype.verifyIdToken;
	const originalFindOne = User.findOne;
	const originalCreate = User.create;
	const originalFindById = User.findById;
	const originalSessionCreate = Session.create;
	let createdUser;

	OAuthTransaction.findOneAndDelete = async (filter) => {
		assert.equal(filter.stateHash, hashOAuthSecret(state));
		assert.equal(filter.provider, "google");
		assert.equal(filter.browserBindingHash, hashOAuthSecret(bindingSecret));
		assert.ok(filter.expiresAt.$gt instanceof Date);
		return {
			provider: "google",
			browserBindingHash: hashOAuthSecret(bindingSecret),
			expiresAt: new Date(Date.now() + 60_000),
		};
	};
	OAuth2Client.prototype.getToken = async (code) => {
		assert.equal(code, "mock-code");
		return { tokens: { id_token: "mock-id-token" } };
	};
	OAuth2Client.prototype.verifyIdToken = async ({ idToken, audience }) => {
		assert.equal(idToken, "mock-id-token");
		assert.equal(audience, "mock.apps.googleusercontent.com");
		return {
			getPayload: () => ({
				sub: "google-subject",
				email: "participant@example.test",
				email_verified: true,
				name: "Participant",
			}),
		};
	};
	User.findOne = async (query) => {
		assert.deepEqual(query, { googleId: "google-subject" });
		return null;
	};
	User.create = async (document) => {
		createdUser = document;
		return { ...document, _id: "64b000000000000000000011" };
	};
	User.findById = async () => ({ _id: "64b000000000000000000011", role: "participant" });
	Session.create = async (document) => ({ ...document, _id: "64b000000000000000000021" });
	t.after(() => {
		OAuthTransaction.findOneAndDelete = originalDelete;
		OAuth2Client.prototype.getToken = originalGetToken;
		OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
		User.findOne = originalFindOne;
		User.create = originalCreate;
		User.findById = originalFindById;
		Session.create = originalSessionCreate;
	});

	const res = mockResponse();
	await getPostHandler(authRouter, "/google/callback")({
		body: { code: "mock-code", state, userType: "host" },
		headers: { cookie: `oauth_google_binding=${bindingSecret}` },
	}, res);

	assert.equal(res.statusCode, 200);
	assert.equal(createdUser.role, "participant");
	assert.equal(res.body.user.role, "participant");
	if (process.env.HTTP_SESSION_AUTH_ENABLED === "true") {
		assert.equal(typeof res.body.csrfToken, "string");
		assert.equal(res.body.token, undefined);
	} else {
		assert.equal(typeof res.body.token, "string");
		assert.equal(res.body.csrfToken, undefined);
	}
	assert.match(res.headers[0][1], /Max-Age=0/);
});

test("GitHub callback uses verified email and creates only participant after valid state", async (t) => {
	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();
	const originalDelete = OAuthTransaction.findOneAndDelete;
	const originalFindOne = User.findOne;
	const originalCreate = User.create;
	const originalFindById = User.findById;
	const originalFetch = globalThis.fetch;
	const originalSessionCreate = Session.create;
	let createdUser, session, linkUserId;
	const fetchCalls = [];

	OAuthTransaction.findOneAndDelete = async (filter) => {
		assert.equal(filter.stateHash, hashOAuthSecret(state));
		assert.equal(filter.provider, "github");
		assert.equal(filter.browserBindingHash, hashOAuthSecret(bindingSecret));
		return {
			provider: "github", linkUserId,
			browserBindingHash: hashOAuthSecret(bindingSecret),
			expiresAt: new Date(Date.now() + 60_000),
		};
	};
	globalThis.fetch = async (url, options) => {
		fetchCalls.push({ url: String(url), options });
		if (String(url).includes("login/oauth/access_token")) {
			const body = JSON.parse(options.body);
			assert.equal(body.code, "mock-code");
			assert.equal(body.redirect_uri, "http://localhost:5173/auth/github/callback");
			return { ok: true, json: async () => ({ access_token: "mock-access-token" }) };
		}
		if (String(url).endsWith("/user")) {
			return {
				ok: true,
				json: async () => ({ id: 123, login: "participant", email: null }),
			};
		}
		return {
			ok: true,
			json: async () => [
				{ primary: true, verified: true, email: "participant@example.test" },
				{ primary: false, verified: false, email: "other@example.test" },
			],
		};
	};
	User.findOne = async (query) => {
		assert.deepEqual(query, { githubId: "123" });
		return null;
	};
	User.create = async (document) => {
		createdUser = document;
		return { ...document, _id: "64b000000000000000000012" };
	};
	User.findById = async () => ({ _id: "64b000000000000000000012", role: "participant" });
	Session.create = async (document) => (session = { ...document, _id: "64b000000000000000000022" });
	t.after(() => {
		OAuthTransaction.findOneAndDelete = originalDelete;
		User.findOne = originalFindOne;
		User.create = originalCreate;
		User.findById = originalFindById;
		globalThis.fetch = originalFetch;
		Session.create = originalSessionCreate;
	});

	const res = mockResponse();
	await getPostHandler(authRouter, "/github/callback")({
		body: { code: "mock-code", state, userType: "host" },
		headers: { cookie: `oauth_github_binding=${bindingSecret}` },
	}, res);

	assert.equal(res.statusCode, 200);
	assert.equal(fetchCalls.length, 3);
	assert.equal(createdUser.role, "participant");
	assert.equal(createdUser.email, "participant@example.test");
	assert.equal(res.body.user.role, "participant");
	assert.match(res.headers[0][1], /Max-Age=0/);

	const callback = getPostHandler(authRouter, "/github/callback");
	const req = {
		method: "POST",
		body: { state, code: "mock-code" },
		headers: {
			origin: "http://localhost:5173",
			"x-csrf-token": res.body.csrfToken,
			authorization: `Bearer ${res.body.token}`,
			cookie: [`oauth_github_binding=${bindingSecret}`, ...res.headers.slice(1, 3).map(([, value]) => value.split(";")[0])].join("; "),
		},
	};
	User.create = async () => { throw Object.assign(new Error(), { code: 11000, keyPattern: { email: 1 } }); };
	const conflict = mockResponse();
	await callback(req, conflict);
	assert.equal(conflict.statusCode, 409);
	assert.match(conflict.body.message, /Connect GitHub/);
	assert.equal(conflict.body.code, "GITHUB_LINK_REQUIRED");

	t.mock.method(Session, "findOne", async () => session);
	const update = t.mock.method(User, "updateOne", async () => ({ modifiedCount: 1 }));
	const account = { _id: "64b000000000000000000012", email: "other@example.test", role: "host", tokenVersion: 0 };
	User.findById = async () => account;
	linkUserId = "64b000000000000000000099";
	const switched = mockResponse();
	await callback(req, switched);
	assert.match(switched.body.message, /original account/);
	linkUserId = account._id;
	const mismatch = mockResponse();
	await callback(req, mismatch);
	assert.match(mismatch.body.message, /Verify your CodeClash email/);
	assert.equal(update.mock.callCount(), 0);

	account.email = createdUser.email;
	const success = mockResponse();
	await callback(req, success);
	assert.deepEqual(success.body, { linked: true });
	assert.equal(update.mock.callCount(), 1);
	assert.deepEqual(update.mock.calls[0].arguments, [
		{ _id: account._id, email: account.email, githubId: { $exists: false }, tokenVersion: 0 },
		{ $set: { githubId: "123" } },
	]);

	linkUserId = undefined;
	User.findOne = async ({ githubId }) => githubId === "123" ? account : null;
	const login = mockResponse();
	await callback(req, login);
	assert.equal(login.body.redirect, "/host");
	account.status = "suspended";
	const blocked = mockResponse();
	await callback(req, blocked);
	assert.equal(blocked.statusCode, 403);
	assert.equal(blocked.body.token, undefined);
});

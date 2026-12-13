import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import Session from "../src/models/Session.js";
import User from "../src/models/User.js";
import OAuthTransaction from "../src/models/OAuthTransaction.js";
import { hashSessionId, createSessionService } from "../src/security/sessionService.js";
import { createSessionJwtService } from "../src/security/jwt.js";
import {
	consumeOAuthTransactionRecord,
	findOrCreateOAuthUser,
	generateOAuthSecret,
	hashOAuthSecret,
} from "../src/security/oauth.js";
import { assertIsolatedSessionMongoTarget } from "./sessionIntegrationTarget.js";

const databaseName = `codeclash_sessions_${process.pid}_${randomBytes(6).toString("hex")}`;
const mongoUri = process.env.CODECLASH_SESSION_INTEGRATION_MONGO_URI
	|| "mongodb://127.0.0.1:27018/?replicaSet=rs0";

test("session lifecycle persists safely in an isolated MongoDB replica set", async (t) => {
	assertIsolatedSessionMongoTarget(mongoUri);
	let connected = false;
	t.after(async () => {
		if (!connected) return;
		await mongoose.connection.dropDatabase();
		await mongoose.disconnect();
	});

	await mongoose.connect(mongoUri, { dbName: databaseName });
	connected = true;
	assert.equal(mongoose.connection.name, databaseName);

	await Promise.all([User.syncIndexes(), Session.syncIndexes()]);
	const indexes = await Session.collection.listIndexes().toArray();
	assert.equal(
		indexes.some((index) => index.name === "session_id_hash_unique" && index.unique === true),
		true,
	);
	assert.equal(
		indexes.some((index) => index.name === "session_expiry_ttl" && index.expireAfterSeconds === 0),
		true,
	);
	assert.equal(
		indexes.some((index) => index.name === "session_user_expiry"),
		true,
	);

	const passwordHash = await bcrypt.hash("isolated-password", 4);
	const firstUser = await User.create({
		email: `session-${process.pid}@example.test`,
		password: passwordHash,
		role: "participant",
	});
	assert.equal(await bcrypt.compare("isolated-password", firstUser.password), true);
	const secondUser = await User.create({
		email: `session-deleted-${process.pid}@example.test`,
		password: "synthetic-hash",
		role: "participant",
	});
	const service = createSessionService({
		sessionModel: Session,
		userModel: User,
		tokenService: createSessionJwtService(randomBytes(32).toString("base64url")),
		ttlSeconds: 3600,
	});

	const created = await service.createSession(String(firstUser._id));
	const claims = jwt.decode(created.token);
	const stored = await Session.findOne({ sessionIdHash: hashSessionId(claims.jti) });
	assert.ok(stored);
	assert.equal(String(stored.user), String(firstUser._id));
	assert.equal(stored.expiresAt.getTime() > stored.createdAt.getTime(), true);
	assert.equal(Object.hasOwn(stored.toObject(), "token"), false);
	assert.equal(Object.hasOwn(stored.toObject(), "sessionId"), false);

	const lookedUp = await service.lookupSession(created.token);
	assert.equal(String(lookedUp.user._id), String(firstUser._id));
	assert.equal(String(lookedUp.session._id), String(stored._id));

	stored.expiresAt = new Date(Date.now() - 1000);
	await stored.save();
	assert.equal(await service.lookupSession(created.token), null);

	const revokedSession = await service.createSession(String(firstUser._id));
	const concurrentRevocations = await Promise.all([
		service.revokeSession(revokedSession.token),
		service.revokeSession(revokedSession.token),
	]);
	assert.equal(concurrentRevocations.filter(Boolean).length, 1);
	assert.equal(await service.lookupSession(revokedSession.token), null);
	assert.ok((await Session.findOne({ sessionIdHash: hashSessionId(jwt.decode(revokedSession.token).jti) })).revokedAt);

	const deletedUserSession = await service.createSession(String(secondUser._id));
	await User.deleteOne({ _id: secondUser._id });
	assert.equal(await service.lookupSession(deletedUserSession.token), null);

	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();
	const transaction = await OAuthTransaction.create({
		stateHash: hashOAuthSecret(state),
		provider: "google",
		browserBindingHash: hashOAuthSecret(bindingSecret),
		expiresAt: new Date(Date.now() + 60_000),
	});
	assert.ok(transaction);
	const consumption = await Promise.all([
		consumeOAuthTransactionRecord(OAuthTransaction, { provider: "google", state, bindingSecret }),
		consumeOAuthTransactionRecord(OAuthTransaction, { provider: "google", state, bindingSecret }),
	]);
	assert.equal(consumption.filter(Boolean).length, 1);
	assert.equal(await consumeOAuthTransactionRecord(OAuthTransaction, {
		provider: "google",
		state,
		bindingSecret,
	}), null);

	const linkedUser = await findOrCreateOAuthUser(User, {
		provider: "google",
		providerId: "isolated-google-subject",
		email: `oauth-${process.pid}@example.test`,
		fullName: "Synthetic OAuth",
		avatar: null,
	});
	const duplicateLookup = await findOrCreateOAuthUser(User, {
		provider: "google",
		providerId: "isolated-google-subject",
		email: `duplicate-${process.pid}@example.test`,
		fullName: "Duplicate Lookup",
		avatar: null,
	});
	assert.equal(String(linkedUser._id), String(duplicateLookup._id));
});

import { isAccountActive } from "./account.js";
import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { getConfig } from "../config.js";
import Session from "../models/Session.js";
import User from "../models/User.js";
import { createSessionJwtService } from "./jwt.js";

const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const MAX_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const SESSION_ID_CREATION_ATTEMPTS = 3;

export function hashSessionId(sessionId) {
	return createHash("sha256").update(sessionId, "utf8").digest("hex");
}

function isDuplicateSessionIdError(error) {
	return error?.code === 11000;
}

function isExpectedJwtError(error) {
	return error instanceof jwt.JsonWebTokenError;
}

function readSessionClaims(token, tokenService, now) {
	if (typeof token !== "string" || token.length === 0 || token.length > 8192) {
		return null;
	}

	let claims;
	try {
		claims = tokenService.verify(token, {
			clockTimestamp: Math.floor(now.getTime() / 1000),
		});
	} catch (error) {
		if (isExpectedJwtError(error)) return null;
		throw error;
	}

	if (
		!claims ||
		claims.purpose !== "session" ||
		typeof claims.sub !== "string" ||
		!mongoose.isValidObjectId(claims.sub) ||
		typeof claims.jti !== "string" ||
		!SESSION_ID_PATTERN.test(claims.jti) ||
		!Number.isInteger(claims.exp)
	) {
		return null;
	}

	return claims;
}

export function createSessionService({
	sessionModel = Session,
	userModel = User,
	tokenService,
	ttlSeconds,
	now = () => new Date(),
	createSessionId = () => randomBytes(32).toString("base64url"),
} = {}) {
	const config = tokenService && ttlSeconds !== undefined ? null : getConfig();
	const sessionTtlSeconds = ttlSeconds ?? config.sessionTtlSeconds;
	if (
		!Number.isInteger(sessionTtlSeconds) ||
		sessionTtlSeconds < 1 ||
		sessionTtlSeconds > MAX_SESSION_TTL_SECONDS
	) {
		throw new RangeError(`Session lifetime must be an integer from 1 to ${MAX_SESSION_TTL_SECONDS} seconds`);
	}
	const jwtService = tokenService || createSessionJwtService(config.jwtSecret);

	async function createSession(userId, loginMethod = "password") {
		if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
			throw new TypeError("A valid user identifier is required to create a session");
		}

		const user = await userModel.findById(userId);
		if (!user) {
			const error = new Error("Cannot create a session for a missing user");
			error.code = "SESSION_USER_NOT_FOUND";
			throw error;
		}

		const createdAt = now();
		const expiresAt = new Date(createdAt.getTime() + sessionTtlSeconds * 1000);
		for (let attempt = 0; attempt < SESSION_ID_CREATION_ATTEMPTS; attempt += 1) {
			const sessionId = createSessionId();
			if (typeof sessionId !== "string" || !SESSION_ID_PATTERN.test(sessionId)) {
				throw new TypeError("Session identifiers must be 32-byte base64url values");
			}

			const token = jwtService.sign({
				userId: user._id,
				sessionId,
				issuedAt: createdAt,
				expiresAt,
			});
			try {
				const session = await sessionModel.create({
					sessionIdHash: hashSessionId(sessionId),
					user: user._id,
					loginMethod, tokenVersion: user.tokenVersion ?? 0,
					createdAt,
					expiresAt,
					revokedAt: null,
				});
				return { token, session };
			} catch (error) {
				if (!isDuplicateSessionIdError(error) || attempt === SESSION_ID_CREATION_ATTEMPTS - 1) {
					throw error;
				}
			}
		}

		throw new Error("Unable to allocate a unique session identifier");
	}

	async function lookupSession(token) {
		const currentTime = now();
		const claims = readSessionClaims(token, jwtService, currentTime);
		if (!claims) return null;

		const session = await sessionModel.findOne({
			sessionIdHash: hashSessionId(claims.jti),
		});
		if (
			!session ||
			session.revokedAt ||
			!(session.expiresAt instanceof Date) ||
			session.expiresAt.getTime() <= currentTime.getTime() ||
			String(session.user) !== claims.sub
		) {
			return null;
		}

		const user = await userModel.findById(claims.sub);
		if (!isAccountActive(user, session)) return null;
		return {
			session,
			user,
			jwtExpiresAt: new Date(claims.exp * 1000),
		};
	}

	async function revokeSession(token) {
		const currentTime = now();
		const claims = readSessionClaims(token, jwtService, currentTime);
		if (!claims) return false;

		const session = await sessionModel.findOneAndUpdate(
			{
				sessionIdHash: hashSessionId(claims.jti),
				user: claims.sub,
				revokedAt: null,
			},
			{ $set: { revokedAt: currentTime } },
			{ returnDocument: "after" },
		);
		return Boolean(session);
	}

	return Object.freeze({ createSession, lookupSession, revokeSession });
}

let defaultSessionService;

function getDefaultSessionService() {
	if (!defaultSessionService) {
		defaultSessionService = createSessionService();
	}
	return defaultSessionService;
}

export function createSession(userId, loginMethod = "password") {
	return getDefaultSessionService().createSession(userId, loginMethod);
}

export function lookupSession(token) {
	return getDefaultSessionService().lookupSession(token);
}

export function revokeSession(token) {
	return getDefaultSessionService().revokeSession(token);
}

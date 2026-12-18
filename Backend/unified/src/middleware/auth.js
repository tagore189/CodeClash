import mongoose from "mongoose";
import User from "../models/User.js";
import { verifyToken } from "../security/jwt.js";
import { getConfig } from "../config.js";
import { createSessionCookieUtilities, parseCookieHeader } from "../security/sessionCookies.js";
import { lookupSession, revokeSession } from "../security/sessionService.js";
import { createCsrfUtilities, isSafeHttpMethod, validateRequestOrigin } from "../security/csrf.js";
import { isAccountActive } from "../security/account.js";
import { logSafeError } from "./safeErrors.js";

export function createAuthenticateToken({
	findUserById = (id) => User.findById(id),
	verifyJwt = verifyToken,
} = {}) {
	return async function authenticateToken(req, res, next) {
		const authorization = req.headers?.authorization;
		const match = typeof authorization === "string"
			? authorization.match(/^Bearer\s+(\S+)$/i)
			: null;

		if (!match) {
			return res.status(401).json({ message: "Authentication required" });
		}

		let decoded;
		try {
			decoded = verifyJwt(match[1]);
		} catch {
			return res.status(401).json({ message: "Invalid authentication token" });
		}

		if (!decoded || typeof decoded.id !== "string" || !mongoose.isValidObjectId(decoded.id)) {
			return res.status(401).json({ message: "Invalid authentication token" });
		}

		try {
			const user = await findUserById(decoded.id);
			if (!isAccountActive(user, decoded)) {
				return res.status(401).json({ message: "Authentication required" });
			}
			req.user = user;
			return next();
		} catch (error) {
			logSafeError(req, error, "bearer_account_lookup_failed");
			return res.status(500).json({ message: "Unable to verify account access" });
		}
	};
}

export function createAuthenticateSession({
	readSessionToken,
	lookupSession,
	csrfUtilities,
	sessionCookieName,
	csrfCookieName,
	trustedOrigins,
} = {}) {
	if (typeof readSessionToken !== "function" || typeof lookupSession !== "function") {
		throw new TypeError("Session cookie reader and lookup function are required");
	}

	return async function authenticateSession(req, res, next) {
		const method = typeof req.method === "string" ? req.method.toUpperCase() : "";
		if (!isSafeHttpMethod(method)) {
			if (
				!csrfUtilities ||
				typeof trustedOrigins !== "object" ||
				!validateRequestOrigin(req, trustedOrigins, { allowMissing: getConfig().nodeEnv !== "production" }) ||
				typeof req.headers?.["x-csrf-token"] !== "string"
			) {
				return res.status(403).json({ message: "CSRF protection is required" });
			}
		}
		let token;
		try {
			token = readSessionToken(req);
		} catch {
			return res.status(401).json({ message: "Invalid session cookie" });
		}
		if (!token) {
			return res.status(401).json({ message: "Authentication required" });
		}

		try {
			const result = await lookupSession(token);
			if (!result?.user || !result?.session) {
				return res.status(401).json({ message: "Authentication required" });
			}
			req.user = result.user;
			req.authSession = result.session;

			if (!isSafeHttpMethod(method)) {
				if (
					!csrfUtilities ||
					typeof trustedOrigins !== "object" ||
					!validateRequestOrigin(req, trustedOrigins) ||
					typeof req.headers?.["x-csrf-token"] !== "string"
				) {
					return res.status(403).json({ message: "CSRF protection is required" });
				}
				let csrfCookie;
				try {
					csrfCookie = parseCookieHeader(req.headers?.cookie).get(csrfCookieName);
				} catch {
					return res.status(403).json({ message: "Invalid CSRF context" });
				}
				const headerToken = req.headers["x-csrf-token"];
				if (
					!csrfCookie ||
					headerToken !== csrfCookie ||
					!csrfUtilities.verify(headerToken, result.session.sessionIdHash)
				) {
					return res.status(403).json({ message: "Invalid or expired CSRF token" });
				}
				req.csrfValidated = true;
			}
			return next();
		} catch (error) {
			logSafeError(req, error, "session_account_lookup_failed");
			return res.status(500).json({ message: "Unable to verify session access" });
		}
	};
}

export function getDefaultHttpAuthentication() {
	const config = getConfig();
	const sessionCookies = createSessionCookieUtilities(config);
	const csrfUtilities = createCsrfUtilities(config.jwtSecret);
	return createAuthenticateSession({
		readSessionToken: sessionCookies.read,
		lookupSession,
		csrfUtilities,
		sessionCookieName: sessionCookies.name,
		csrfCookieName: config.isProduction
			? "__Host-codeclash_csrf"
			: "codeclash_csrf",
		trustedOrigins: config.corsOrigins,
	});
}

const legacyAuthenticateToken = createAuthenticateToken();
const httpSessionAuthenticate = getDefaultHttpAuthentication();

export async function authenticateToken(req, res, next) {
	const config = getConfig();
	if (config.httpSessionAuthEnabled) {
		return httpSessionAuthenticate(req, res, next);
	}
	const authorization = req.headers?.authorization;
	if (typeof authorization === "string" && /^Bearer\s+\S+$/i.test(authorization)) {
		return legacyAuthenticateToken(req, res, next);
	}
	return legacyAuthenticateToken(req, res, next);
}

export function requireRole(role) {
	return (req, res, next) => {
		if (!req.user) {
			return res.status(401).json({ message: "Authentication required" });
		}
		if (req.user.role !== role) {
			return res.status(403).json({ message: "Insufficient permissions" });
		}
		return next();
	};
}

export function requireResourceOwner({
	loadResource,
	idParam = "id",
	ownerField = "user",
	allowUnowned = false,
}) {
	return async (req, res, next) => {
		if (!req.user) {
			return res.status(401).json({ message: "Authentication required" });
		}

		let resource;
		try {
			resource = await loadResource(req.params?.[idParam], req);
		} catch (error) {
			if (error?.name === "CastError") {
				return res.status(400).json({ message: "Invalid resource identifier" });
			}
			logSafeError(req, error, "resource_access_lookup_failed");
			return res.status(500).json({ message: "Unable to verify resource access" });
		}

		if (!resource) {
			return res.status(404).json({ message: "Resource not found" });
		}

		const owner = resource[ownerField];
		if (owner == null && allowUnowned) {
			req.resource = resource;
			return next();
		}

		const ownerId = owner?._id ?? owner;
		if (ownerId == null || String(ownerId) !== String(req.user._id)) {
			return res.status(403).json({ message: "Resource access denied" });
		}

		req.resource = resource;
		return next();
	};
}

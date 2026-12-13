import express from "express";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import OAuthTransaction from "../models/OAuthTransaction.js";
import { getConfig } from "../config.js";
import { createSessionCookieUtilities, parseCookieHeader } from "../security/sessionCookies.js";
import { createSession, lookupSession, revokeSession } from "../security/sessionService.js";
import { signToken } from "../security/jwt.js";
import { createCsrfUtilities, validateRequestOrigin } from "../security/csrf.js";
import { authenticateToken, getDefaultHttpAuthentication } from "../middleware/auth.js";
import { socketSessionRegistry } from "../security/socketSessionRegistry.js";
import {
	consumeOAuthTransactionRecord,
	createOAuthBindingCookie,
	findOrCreateOAuthUser,
	generateOAuthSecret,
	hashOAuthSecret,
	isValidOAuthSecret,
	OAUTH_TRANSACTION_TTL_SECONDS,
	parseCookies,
} from "../security/oauth.js";

const router = express.Router();
const config = getConfig();
const sessionCookies = createSessionCookieUtilities(config);
const csrfUtilities = createCsrfUtilities(config.jwtSecret);
const authenticateSession = getDefaultHttpAuthentication();
const CSRF_COOKIE_NAME = config.isProduction ? "__Host-codeclash_csrf" : "codeclash_csrf";
const PRE_AUTH_COOKIE_NAME = config.isProduction ? "__Host-codeclash_pre_auth" : "codeclash_pre_auth";
const PRE_AUTH_CONTEXT_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function csrfCookieValue(token, clear = false) {
	const expires = clear ? "Thu, 01 Jan 1970 00:00:00 GMT" : new Date(Date.now() + 15 * 60 * 1000).toUTCString();
	const parts = [
		`${clear ? CSRF_COOKIE_NAME : CSRF_COOKIE_NAME}=${clear ? "" : encodeURIComponent(token)}`,
		"Max-Age=" + (clear ? "0" : "900"),
		`Expires=${expires}`,
		"Path=/",
		"HttpOnly",
		"SameSite=Lax",
	];
	if (config.isProduction || !config.allowInsecureDevelopmentCookies) parts.push("Secure");
	return parts.join("; ");
}

function preAuthCookieValue(context, clear = false) {
	const parts = [
		`${PRE_AUTH_COOKIE_NAME}=${clear ? "" : encodeURIComponent(context)}`,
		"Max-Age=" + (clear ? "0" : "900"),
		`Expires=${clear ? "Thu, 01 Jan 1970 00:00:00 GMT" : new Date(Date.now() + 15 * 60 * 1000).toUTCString()}`,
		"Path=/",
		"HttpOnly",
		"SameSite=Lax",
	];
	if (config.isProduction || !config.allowInsecureDevelopmentCookies) parts.push("Secure");
	return parts.join("; ");
}

function issueAuthenticatedSession(res, sessionResult) {
	sessionCookies.issue(res, sessionResult.token);
	const csrfToken = csrfUtilities.sign(sessionResult.session.sessionIdHash);
	res.append("Set-Cookie", csrfCookieValue(csrfToken));
	res.append("Set-Cookie", preAuthCookieValue("", true));
	return csrfToken;
}

function requirePreAuthCsrf(req, res, next) {
	if (!config.httpSessionAuthEnabled) return next();
	if (!validateRequestOrigin(req, config.corsOrigins, { allowMissing: config.nodeEnv !== "production" })) {
		return res.status(403).json({ message: "Origin validation failed" });
	}
	const headerToken = req.headers?.["x-csrf-token"];
	let cookies;
	try {
		cookies = parseCookieHeader(req.headers?.cookie);
	} catch {
		return res.status(403).json({ message: "Invalid CSRF context" });
	}
	const context = cookies.get(PRE_AUTH_COOKIE_NAME);
	const cookieToken = cookies.get(CSRF_COOKIE_NAME);
	if (
		config.nodeEnv !== "production" &&
		typeof headerToken !== "string" &&
		typeof context !== "string" &&
		typeof cookieToken !== "string"
	) {
		return next();
	}
	if (
		typeof headerToken !== "string" ||
		typeof context !== "string" ||
		!PRE_AUTH_CONTEXT_PATTERN.test(context) ||
		!cookieToken ||
		headerToken !== cookieToken
	) {
		return res.status(403).json({ message: "CSRF protection is required" });
	}
	const contextHash = createHash("sha256").update(context).digest("hex");
	if (!csrfUtilities.verify(headerToken, contextHash)) {
		return res.status(403).json({ message: "Invalid or expired CSRF token" });
	}
	req.csrfValidated = true;
	return next();
}

function oauthError(res, status, message) {
	return res.status(status).json({ message });
}

function setBindingCookie(res, provider, secret) {
	res.append("Set-Cookie", createOAuthBindingCookie(provider, secret, {
		secure: config.isProduction,
	}));
}

function clearBindingCookie(res, provider) {
	res.append("Set-Cookie", createOAuthBindingCookie(provider, "", {
		secure: config.isProduction,
		clear: true,
	}));
}

async function createOAuthTransaction(res, provider) {
	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();
	const expiresAt = new Date(Date.now() + OAUTH_TRANSACTION_TTL_SECONDS * 1000);

	await OAuthTransaction.create({
		stateHash: hashOAuthSecret(state),
		provider,
		browserBindingHash: hashOAuthSecret(bindingSecret),
		expiresAt,
	});

	setBindingCookie(res, provider, bindingSecret);
	return state;
}

async function consumeOAuthTransaction(req, res, provider) {
	const state = req.body?.state;
	if (!isValidOAuthSecret(state)) {
		return { error: oauthError(res, 400, "Invalid or missing OAuth state") };
	}

	const cookies = parseCookies(req.headers.cookie);
	const bindingSecret = cookies.get(`oauth_${provider}_binding`);
	if (!isValidOAuthSecret(bindingSecret)) {
		return { error: oauthError(res, 400, "OAuth browser session is invalid") };
	}

	let transaction;
	try {
		transaction = await consumeOAuthTransactionRecord(OAuthTransaction, {
			provider,
			state,
			bindingSecret,
		});
	} catch {
		return { error: oauthError(res, 400, "OAuth transaction could not be validated") };
	}

	if (!transaction) {
		return { error: oauthError(res, 400, "OAuth transaction is invalid, expired, or already used") };
	}

	return { transaction };
}

router.get("/csrf", async (req, res) => {
	res.set("Cache-Control", "no-store");
	if (!config.httpSessionAuthEnabled) {
		return res.json({ csrfToken: null });
	}
	let cookies;
	try {
		cookies = parseCookieHeader(req.headers?.cookie);
	} catch {
		return res.status(400).json({ message: "Invalid cookie context" });
	}
	const existingSessionToken = sessionCookies.read(req);
	if (existingSessionToken) {
		const { lookupSession } = await import("../security/sessionService.js");
		const result = await lookupSession(existingSessionToken);
		if (result?.session) {
			const csrfToken = csrfUtilities.sign(result.session.sessionIdHash);
			res.append("Set-Cookie", csrfCookieValue(csrfToken));
			return res.json({ csrfToken });
		}
	}
	let context = cookies.get(PRE_AUTH_COOKIE_NAME);
	if (typeof context !== "string" || !PRE_AUTH_CONTEXT_PATTERN.test(context)) {
		context = randomBytes(32).toString("base64url");
	}
	const contextHash = createHash("sha256").update(context).digest("hex");
	const csrfToken = csrfUtilities.sign(contextHash);
	res.append("Set-Cookie", preAuthCookieValue(context));
	res.append("Set-Cookie", csrfCookieValue(csrfToken));
	return res.json({ csrfToken });
});

router.post("/signup", requirePreAuthCsrf, async (req, res) => {
	const { email, password } = req.body;
	if (!email || !password) {
		return res.status(400).json({ message: "All fields required" });
	}
	try {
		const existing = await User.findOne({ email });
		if (existing) {
			return res.status(400).json({
				message: `Email already registered as ${existing.role}. Please login instead or use a different email.`,
			});
		}
		const hashed = await bcrypt.hash(password, 10);
		const user = await User.create({ email, password: hashed, role: "participant" });
		if (!config.httpSessionAuthEnabled) {
			const token = signToken(String(user._id), user.role);
			return res.status(201).json({ token, redirect: "/prompt", role: user.role });
		}
		const sessionResult = await createSession(String(user._id));
		const csrfToken = issueAuthenticatedSession(res, sessionResult);
		return res.status(201).json({
			redirect: "/prompt",
			role: user.role,
			csrfToken,
			user: { id: String(user._id), email: user.email, role: user.role },
		});
	} catch {
		return res.status(500).json({ message: "Server error during signup." });
	}
});

router.post("/login", requirePreAuthCsrf, async (req, res) => {
	const { email, password } = req.body;
	if (!email || !password) {
		return res.status(400).json({ message: "All fields required" });
	}
	try {
		const user = await User.findOne({ email });
		if (!user) {
			return res.status(400).json({ message: "No account found with this email. Please signup first." });
		}
		const ok = await bcrypt.compare(password, user.password);
		if (!ok) return res.status(400).json({ message: "Invalid credentials." });
		if (!config.httpSessionAuthEnabled) {
			const token = signToken(String(user._id), user.role);
			const redirect = user.role === "host" ? "/host" : "/prompt";
			return res.status(200).json({ token, redirect, role: user.role });
		}
		const sessionResult = await createSession(String(user._id));
		const csrfToken = issueAuthenticatedSession(res, sessionResult);
		const redirect = user.role === "host" ? "/host" : "/prompt";
		return res.status(200).json({
			redirect,
			role: user.role,
			csrfToken,
			user: { id: String(user._id), email: user.email, role: user.role },
		});
	} catch {
		return res.status(500).json({ message: "Server error during login." });
	}
});

router.post("/google", requirePreAuthCsrf, async (_req, res) => {
	if (!config.googleOAuth.enabled) {
		return oauthError(res, 503, "Google OAuth is not configured");
	}
	try {
		const state = await createOAuthTransaction(res, "google");
		const client = new OAuth2Client(
			config.googleOAuth.clientId,
			config.googleOAuth.clientSecret,
			config.googleOAuth.redirectUri,
		);
		const authUrl = client.generateAuthUrl({
			access_type: "offline",
			scope: [
				"https://www.googleapis.com/auth/userinfo.email",
				"https://www.googleapis.com/auth/userinfo.profile",
			],
			state,
			include_granted_scopes: true,
			redirect_uri: config.googleOAuth.redirectUri,
		});
		return res.json({ authUrl });
	} catch {
		return oauthError(res, 500, "Failed to start Google authentication");
	}
});

router.post("/google/callback", async (req, res) => {
	clearBindingCookie(res, "google");
	if (!config.googleOAuth.enabled) {
		return oauthError(res, 503, "Google OAuth is not configured");
	}
	const consumed = await consumeOAuthTransaction(req, res, "google");
	if (consumed.error) return consumed.error;
	const { code, providerError } = req.body || {};
	if (providerError === true) {
		return oauthError(res, 400, "Google authentication was denied");
	}
	if (typeof code !== "string" || code.length === 0 || code.length > 2048) {
		return oauthError(res, 400, "Invalid Google authorization response");
	}

	try {
		const client = new OAuth2Client(
			config.googleOAuth.clientId,
			config.googleOAuth.clientSecret,
			config.googleOAuth.redirectUri,
		);
		const { tokens } = await client.getToken(code);
		if (!tokens.id_token) {
			return oauthError(res, 400, "Google authentication failed");
		}
		const ticket = await client.verifyIdToken({
			idToken: tokens.id_token,
			audience: config.googleOAuth.clientId,
		});
		const payload = ticket.getPayload();
		if (!payload?.email_verified || !payload.email) {
			return oauthError(res, 400, "A verified Google email is required");
		}

		const user = await findOrCreateOAuthUser(User, {
			provider: "google",
			providerId: payload.sub,
			email: payload.email,
			fullName: payload.name,
			avatar: payload.picture,
		});

		if (!config.httpSessionAuthEnabled) {
			const token = signToken(String(user._id), user.role);
			return res.status(200).json({
				token,
				redirect: user.role === "host" ? "/host" : "/prompt",
				user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
			});
		}
		const sessionResult = await createSession(String(user._id));
		const csrfToken = issueAuthenticatedSession(res, sessionResult);
		return res.status(200).json({
			redirect: user.role === "host" ? "/host" : "/prompt",
			csrfToken,
			user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
		});
	} catch {
		return oauthError(res, 400, "Google authentication failed");
	}
});

router.post("/github", requirePreAuthCsrf, async (_req, res) => {
	if (!config.githubOAuth.enabled) {
		return oauthError(res, 503, "GitHub OAuth is not configured");
	}
	try {
		const state = await createOAuthTransaction(res, "github");
		const params = new URLSearchParams({
			client_id: config.githubOAuth.clientId,
			redirect_uri: config.githubOAuth.redirectUri,
			scope: "read:user user:email",
			state,
		});
		return res.json({ authUrl: `https://github.com/login/oauth/authorize?${params.toString()}` });
	} catch {
		return oauthError(res, 500, "Failed to start GitHub authentication");
	}
});

router.post("/github/callback", async (req, res) => {
	clearBindingCookie(res, "github");
	if (!config.githubOAuth.enabled) {
		return oauthError(res, 503, "GitHub OAuth is not configured");
	}
	const consumed = await consumeOAuthTransaction(req, res, "github");
	if (consumed.error) return consumed.error;
	const { code, providerError } = req.body || {};
	if (providerError === true) {
		return oauthError(res, 400, "GitHub authentication was denied");
	}
	if (typeof code !== "string" || code.length === 0 || code.length > 2048) {
		return oauthError(res, 400, "Invalid GitHub authorization response");
	}

	try {
		const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
			method: "POST",
			headers: { "Content-Type": "application/json", "Accept": "application/json" },
			body: JSON.stringify({
				client_id: config.githubOAuth.clientId,
				client_secret: config.githubOAuth.clientSecret,
				code,
				redirect_uri: config.githubOAuth.redirectUri,
			}),
		});
		const tokenData = await tokenRes.json();
		if (!tokenRes.ok || !tokenData.access_token) {
			return oauthError(res, 400, "GitHub authentication failed");
		}

		const userRes = await fetch("https://api.github.com/user", {
			headers: {
				Authorization: `Bearer ${tokenData.access_token}`,
				Accept: "application/vnd.github+json",
				"User-Agent": "codeclash-app",
			},
		});
		const githubUser = await userRes.json();
		if (!userRes.ok) {
			return oauthError(res, 400, "GitHub authentication failed");
		}

		const emailsRes = await fetch("https://api.github.com/user/emails", {
			headers: {
				Authorization: `Bearer ${tokenData.access_token}`,
				Accept: "application/vnd.github+json",
				"User-Agent": "codeclash-app",
			},
		});
		const emails = emailsRes.ok ? await emailsRes.json() : [];
		const primaryEmail = emails.find((entry) => entry.primary && entry.verified)
			|| emails.find((entry) => entry.verified);
		const email = primaryEmail?.email || null;
		if (!email) {
			return oauthError(res, 400, "A verified GitHub email is required");
		}

		const user = await findOrCreateOAuthUser(User, {
			provider: "github",
			providerId: githubUser.id,
			email,
			fullName: githubUser.name || githubUser.login,
			avatar: githubUser.avatar_url,
		});

		if (!config.httpSessionAuthEnabled) {
			const token = signToken(String(user._id), user.role);
			return res.status(200).json({
				token,
				redirect: user.role === "host" ? "/host" : "/prompt",
				user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
			});
		}
		const sessionResult = await createSession(String(user._id));
		const csrfToken = issueAuthenticatedSession(res, sessionResult);
		return res.status(200).json({
			redirect: user.role === "host" ? "/host" : "/prompt",
			csrfToken,
			user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
		});
	} catch {
		return oauthError(res, 400, "GitHub authentication failed");
	}
});

router.get("/me", authenticateToken, async (req, res) => {
	const user = req.user;
	return res.json({
		user: {
			id: String(user._id),
			email: user.email,
			role: user.role,
			username: user.username,
			profile: user.profile
				? { fullName: user.profile.fullName, avatar: user.profile.avatar }
				: null,
		},
	});
});

function requireLogoutAuthentication(req, res, next) {
	if (!config.httpSessionAuthEnabled) return next();
	return authenticateSession(req, res, next);
}

router.post("/logout", requireLogoutAuthentication, async (req, res) => {
	if (!config.httpSessionAuthEnabled) {
		return res.status(200).json({ success: true });
	}
	try {
		const sessionToken = sessionCookies.read(req);
		const existingSession = sessionToken ? await lookupSession(sessionToken) : null;
		await revokeSession(sessionToken);
		if (existingSession?.session?.sessionIdHash) {
			socketSessionRegistry.disconnectSession(existingSession.session.sessionIdHash, "Logged out");
		}
		sessionCookies.clear(res);
		res.append("Set-Cookie", csrfCookieValue("", true));
		res.append("Set-Cookie", preAuthCookieValue("", true));
		return res.status(200).json({ success: true });
	} catch {
		sessionCookies.clear(res);
		res.append("Set-Cookie", csrfCookieValue("", true));
		return res.status(500).json({ message: "Unable to complete logout" });
	}
});

export default router;

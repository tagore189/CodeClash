import Session from "../models/Session.js";
import { installAccountMail, issueLink, mailEnabled, securityNotice } from "../security/accountMail.js";
import { isSuperAdmin } from "../security/admin.js";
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
import { isAccountActive } from "../security/account.js";
import { normalizeEmail, requireOnlyFields } from "../middleware/requestSecurity.js";
import { logSafeError } from "../middleware/safeErrors.js";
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
const DUMMY_BCRYPT_HASH = "$2b$10$UL.Fbz4TkYHGtLrNQKb/oecLliEDlQfBG/ue/2z0ZpLTEdj8HNdeq";
const AUTH_FIELDS = new Set(["email", "password", "role", "userType"]);
const REGISTRATION_ACCEPTED_MESSAGE = "If the account can be created, you can continue by logging in.";

function respondWithRegistrationAccepted(res) {
	return res.status(202).json({ message: REGISTRATION_ACCEPTED_MESSAGE, ...(mailEnabled() ? { verificationRequired: true } : {}) });
}

function isAuthPayload(req, res, allowedFields = AUTH_FIELDS) {
	if (!requireOnlyFields(req.body, allowedFields)) {
		res.status(400).json({ message: "Invalid request data", requestId: res.locals?.requestId });
		return false;
	}
	return true;
}

function findUserByEmail(email) {
	return User.findOne({ email });
}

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
	return res.status(status).json({ message, requestId: res.locals?.requestId });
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

async function createOAuthTransaction(res, provider, linkUserId) {
	const state = generateOAuthSecret();
	const bindingSecret = generateOAuthSecret();
	const expiresAt = new Date(Date.now() + OAUTH_TRANSACTION_TTL_SECONDS * 1000);

	await OAuthTransaction.create({
		...(linkUserId ? { linkUserId } : {}),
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
	} catch (error) {
		logSafeError(req, error, "oauth_transaction_lookup_failed");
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
		try {
			const { lookupSession } = await import("../security/sessionService.js");
			const result = await lookupSession(existingSessionToken);
			if (result?.session) {
				const current = cookies.get(CSRF_COOKIE_NAME);
				if (csrfUtilities.verify(current, result.session.sessionIdHash, Date.now() + 120000)) return res.json({ csrfToken: current });
				const csrfToken = csrfUtilities.sign(result.session.sessionIdHash);
				res.append("Set-Cookie", csrfCookieValue(csrfToken));
				return res.json({ csrfToken });
			}
		} catch (error) {
			logSafeError(req, error, "csrf_session_lookup_failed");
			return res.status(503).json({ message: "Unable to initialize request protection" });
		}
	}
	let context = cookies.get(PRE_AUTH_COOKIE_NAME);
	if (typeof context !== "string" || !PRE_AUTH_CONTEXT_PATTERN.test(context)) {
		context = randomBytes(32).toString("base64url");
	}
	const contextHash = createHash("sha256").update(context).digest("hex");
	const current = cookies.get(CSRF_COOKIE_NAME);
	if (csrfUtilities.verify(current, contextHash, Date.now() + 120000)) return res.json({ csrfToken: current });
	const csrfToken = csrfUtilities.sign(contextHash);
	res.append("Set-Cookie", preAuthCookieValue(context));
	res.append("Set-Cookie", csrfCookieValue(csrfToken));
	return res.json({ csrfToken });
});

installAccountMail(router, (req, res, next) => {
	try {
		if (config.httpSessionAuthEnabled && sessionCookies.read(req)) return authenticateSession(req, res, next);
	} catch { return res.sendStatus(400); }
	return requirePreAuthCsrf(req, res, next);
});

router.get("/sessions", authenticateToken, async (req, res) => {
	try {
		const sessions = await Session.find({ user: req.user._id, revokedAt: null, expiresAt: { $gt: new Date() } })
			.select("createdAt expiresAt loginMethod").sort({ createdAt: -1 }).limit(50).lean();
		res.json({ sessions: sessions.map(row => ({ ...row, current: String(row._id) === String(req.authSession?._id) })) });
	} catch { res.sendStatus(503); }
});

router.post("/sessions/revoke-others", authenticateToken, async (req, res) => {
	if (!req.authSession) return res.sendStatus(403);
	try {
		const filter = { user: req.user._id, _id: { $ne: req.authSession._id }, revokedAt: null };
		const others = await Session.find(filter).select("sessionIdHash");
		await Session.updateMany(filter, { $set: { revokedAt: new Date() } });
		for (const row of others) socketSessionRegistry.disconnectSession(row.sessionIdHash);
		res.json({ success: true });
	} catch { res.sendStatus(503); }
});

router.post("/signup", requirePreAuthCsrf, async (req, res) => {
	if (!isAuthPayload(req, res)) return;
	const email = normalizeEmail(req.body?.email);
	const password = req.body?.password;
	const passwordBytes = typeof password === "string" ? Buffer.byteLength(password, "utf8") : 0;
	if (!email || typeof password !== "string" || passwordBytes < 8 || passwordBytes > 72) {
		return res.status(400).json({
			message: "Enter a valid email and a password between 8 and 72 UTF-8 bytes.",
		});
	}
	try {
		const existing = await findUserByEmail(email);
		if (existing) {
			return respondWithRegistrationAccepted(res);
		}
		const hashed = await bcrypt.hash(password, 10);
		const account = await User.create({ email, password: hashed, role: "participant" });
		if (mailEnabled()) void issueLink(account).catch(error => logSafeError(req, error, "verification_delivery_failed"));
		return respondWithRegistrationAccepted(res);
	} catch (error) {
		if (error?.code === 11000) return respondWithRegistrationAccepted(res);
		logSafeError(req, error, "signup_failed");
		return res.status(500).json({
			message: "Server error during signup.",
			requestId: res.locals?.requestId,
		});
	}
});

router.post("/login", requirePreAuthCsrf, async (req, res) => {
	if (!isAuthPayload(req, res)) return;
	const email = normalizeEmail(req.body?.email);
	const password = req.body?.password;
	if (!email || typeof password !== "string") {
		return res.status(400).json({ message: "Enter a valid email and password." });
	}
	try {
		const user = await findUserByEmail(email);
		const ok = await bcrypt.compare(password, user?.password || DUMMY_BCRYPT_HASH);
		if (!user || !ok || !isAccountActive(user)) {
			return res.status(401).json({ message: "Invalid email or password." });
		}
		if (mailEnabled() && user.authProvider === "local" && !user.emailVerifiedAt) {
			return res.status(403).json({ message: "Verify your email first. Use the password reset or verification link below." });
		}
		if (!config.httpSessionAuthEnabled) {
			const token = signToken(String(user._id), user.role, user.tokenVersion ?? 0);
			const redirect = user.role === "host" ? "/host" : "/prompt";
			return res.status(200).json({ token, redirect, role: user.role });
		}
		const sessionResult = await createSession(String(user._id));
		const csrfToken = issueAuthenticatedSession(res, sessionResult);
		securityNotice(user, "A new sign-in occurred at " + new Date().toISOString());
		const redirect = user.role === "host" ? "/host" : "/prompt";
		return res.status(200).json({
			redirect,
			role: user.role,
			csrfToken,
			user: { id: String(user._id), email: user.email, role: user.role },
		});
	} catch (error) {
		logSafeError(req, error, "login_failed");
		return res.status(500).json({
			message: "Server error during login.",
			requestId: res.locals?.requestId,
		});
	}
});

router.post("/google", requirePreAuthCsrf, async (_req, res) => {
	if (!isAuthPayload(_req, res, new Set())) return;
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
	} catch (error) {
		logSafeError(_req, error, "google_oauth_start_failed");
		return oauthError(res, 500, "Failed to start Google authentication");
	}
});

router.post("/google/callback", async (req, res) => {
	clearBindingCookie(res, "google");
	if (!isAuthPayload(req, res, new Set(["state", "code", "providerError", "role", "userType"]))) return;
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

		if (!isAccountActive(user)) return oauthError(res, 403, "Account unavailable.");
		if (!config.httpSessionAuthEnabled) {
			const token = signToken(String(user._id), user.role, user.tokenVersion ?? 0);
			return res.status(200).json({
				token,
				redirect: user.role === "host" ? "/host" : "/prompt",
				user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
			});
		}
		const sessionResult = await createSession(String(user._id), "google");
		const csrfToken = issueAuthenticatedSession(res, sessionResult);
		securityNotice(user, "A new sign-in occurred at " + new Date().toISOString());
		return res.status(200).json({
			redirect: user.role === "host" ? "/host" : "/prompt",
			csrfToken,
			user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
		});
	} catch (error) {
		logSafeError(req, error, "google_oauth_callback_failed");
		return oauthError(res, 400, "Google authentication failed");
	}
});

async function startGitHub(_req, res, linkUserId) {
	if (!isAuthPayload(_req, res, new Set())) return;
	if (!config.githubOAuth.enabled) {
		return oauthError(res, 503, "GitHub OAuth is not configured");
	}
	try {
		const state = await createOAuthTransaction(res, "github", linkUserId);
		const params = new URLSearchParams({
			client_id: config.githubOAuth.clientId,
			redirect_uri: config.githubOAuth.redirectUri,
			scope: "read:user user:email",
			state,
		});
		return res.json({ authUrl: `https://github.com/login/oauth/authorize?${params.toString()}` });
	} catch (error) {
		logSafeError(_req, error, "github_oauth_start_failed");
		return oauthError(res, 500, "Failed to start GitHub authentication");
	}
}

router.post("/github", requirePreAuthCsrf, (req, res) => startGitHub(req, res));
router.post("/github/link", authenticateToken, (req, res) => {
	if (req.user.githubId) return oauthError(res, 409, "GitHub is already connected.");
	return startGitHub(req, res, req.user._id);
});

router.post("/github/callback", async (req, res) => {
	clearBindingCookie(res, "github");
	if (!isAuthPayload(req, res, new Set(["state", "code", "providerError", "role", "userType"]))) return;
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

	const { linkUserId } = consumed.transaction;
	if (linkUserId) {
		let authenticated = false;
		await authenticateToken(req, res, () => { authenticated = true; });
		if (!authenticated) return;
		if (!isAccountActive(req.user) || String(req.user._id) !== String(linkUserId)) {
			return oauthError(res, 403, "Sign in to the original account and reconnect GitHub from your profile.");
		}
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
		if (!userRes.ok || !Number.isSafeInteger(githubUser.id) || githubUser.id <= 0) {
			return oauthError(res, 400, "GitHub authentication failed");
		}

		const emailsRes = await fetch("https://api.github.com/user/emails", {
			headers: {
				Authorization: `Bearer ${tokenData.access_token}`,
				Accept: "application/vnd.github+json",
				"User-Agent": "codeclash-app",
			},
		});
		if (!emailsRes.ok) return oauthError(res, 502, "Unable to read GitHub emails. Check email access and retry.");
		const emails = await emailsRes.json();
		const primaryEmail = emails.find((entry) => entry.primary && entry.verified)
			|| emails.find((entry) => entry.verified);
		const email = normalizeEmail(primaryEmail?.email);
		if (!email) {
			return oauthError(res, 400, "A verified GitHub email is required");
		}

		if (linkUserId) {
			const accountEmail = normalizeEmail(req.user.email);
			if (!accountEmail || !emails.some(entry => entry.verified === true && normalizeEmail(entry.email) === accountEmail)) {
				return oauthError(res, 403, "Verify your CodeClash email in GitHub settings, then reconnect from your profile.");
			}
			const result = await User.updateOne(
				{ _id: linkUserId, email: req.user.email, githubId: { $exists: false }, tokenVersion: req.user.tokenVersion },
				{ $set: { githubId: String(githubUser.id) } },
			);
			if (result.modifiedCount !== 1) return oauthError(res, 409, "Account changed. Check your profile and retry.");
			securityNotice(req.user, "GitHub sign-in was connected to your account.");
			return res.json({ linked: true });
		}

		const user = await findOrCreateOAuthUser(User, {
			provider: "github",
			providerId: githubUser.id,
			email,
			fullName: githubUser.name || githubUser.login,
			avatar: githubUser.avatar_url,
		});

		if (!isAccountActive(user)) return oauthError(res, 403, "Account unavailable.");
		if (!config.httpSessionAuthEnabled) {
			const token = signToken(String(user._id), user.role, user.tokenVersion ?? 0);
			return res.status(200).json({
				token,
				redirect: user.role === "host" ? "/host" : "/prompt",
				user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
			});
		}
		const sessionResult = await createSession(String(user._id), "github");
		const csrfToken = issueAuthenticatedSession(res, sessionResult);
		securityNotice(user, "A new sign-in occurred at " + new Date().toISOString());
		return res.status(200).json({
			redirect: user.role === "host" ? "/host" : "/prompt",
			csrfToken,
			user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
		});
	} catch (error) {
		if (error.code === 11000 && error.keyPattern?.email && !linkUserId) {
			return res.status(409).json({
				code: "GITHUB_LINK_REQUIRED",
				message: "This email already has a CodeClash account. Sign in with your original method, then choose Connect GitHub in Profile.",
			});
		}
		if (error.code === 11000 && error.keyPattern?.githubId) {
			return oauthError(res, 409, "This GitHub account is already connected. Try signing in with GitHub.");
		}
		logSafeError(req, error, "github_oauth_callback_failed");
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
			githubLinked: Boolean(user.githubId),
			isSuperAdmin: isSuperAdmin(user),
			hostRequestPending: Boolean(user.hostRequestedAt),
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
	if (!isAuthPayload(req, res, new Set())) return;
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
	} catch (error) {
		logSafeError(req, error, "logout_failed");
		sessionCookies.clear(res);
		res.append("Set-Cookie", csrfCookieValue("", true));
		return res.status(500).json({
			message: "Unable to complete logout",
			requestId: res.locals?.requestId,
		});
	}
});

export default router;

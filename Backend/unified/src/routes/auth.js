import express from "express";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import OAuthTransaction from "../models/OAuthTransaction.js";
import { getConfig } from "../config.js";
import { signToken } from "../security/jwt.js";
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

const generateToken = (id, role) => signToken(id, role);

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

router.post("/signup", async (req, res) => {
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
		const token = generateToken(user._id, user.role);
		return res.status(201).json({ token, redirect: "/prompt", role: user.role });
	} catch {
		return res.status(500).json({ message: "Server error during signup." });
	}
});

router.post("/login", async (req, res) => {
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
		const token = generateToken(user._id, user.role);
		const redirect = user.role === "host" ? "/host" : "/prompt";
		return res.status(200).json({ token, redirect, role: user.role });
	} catch {
		return res.status(500).json({ message: "Server error during login." });
	}
});

router.get("/google", async (_req, res) => {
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

		const token = generateToken(user._id, user.role);
		return res.status(200).json({
			token,
			redirect: user.role === "host" ? "/host" : "/prompt",
			user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
		});
	} catch {
		return oauthError(res, 400, "Google authentication failed");
	}
});

router.get("/github", async (_req, res) => {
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

		const token = generateToken(user._id, user.role);
		return res.status(200).json({
			token,
			redirect: user.role === "host" ? "/host" : "/prompt",
			user: { id: user._id, email: user.email, role: user.role, profile: user.profile },
		});
	} catch {
		return oauthError(res, 400, "GitHub authentication failed");
	}
});

export default router;

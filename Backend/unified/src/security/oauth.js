import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const OAUTH_TRANSACTION_TTL_SECONDS = 10 * 60;

export function generateOAuthSecret() {
	return randomBytes(32).toString("base64url");
}

export function hashOAuthSecret(value) {
	return createHash("sha256").update(value, "utf8").digest("hex");
}

export function timingSafeHexEqual(left, right) {
	if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) {
		return false;
	}
	const leftBuffer = Buffer.from(left, "utf8");
	const rightBuffer = Buffer.from(right, "utf8");
	return timingSafeEqual(leftBuffer, rightBuffer);
}

export function isValidOAuthSecret(value) {
	return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function parseCookies(cookieHeader) {
	const cookies = new Map();
	if (!cookieHeader) return cookies;
	for (const part of cookieHeader.split(";")) {
		const separator = part.indexOf("=");
		if (separator < 1) continue;
		const name = part.slice(0, separator).trim();
		const value = part.slice(separator + 1).trim();
		try {
			cookies.set(name, decodeURIComponent(value));
		} catch {
			cookies.set(name, value);
		}
	}
	return cookies;
}

export async function consumeOAuthTransactionRecord(
	transactionModel,
	{ provider, state, bindingSecret, now = Date.now() },
) {
	if (
		!["google", "github"].includes(provider) ||
		!isValidOAuthSecret(state) ||
		!isValidOAuthSecret(bindingSecret)
	) {
		return null;
	}

	const browserBindingHash = hashOAuthSecret(bindingSecret);
	const transaction = await transactionModel.findOneAndDelete({
		stateHash: hashOAuthSecret(state),
		provider,
		browserBindingHash,
		expiresAt: { $gt: new Date(now) },
	});

	if (
		!transaction ||
		transaction.provider !== provider ||
		!transaction.expiresAt ||
		transaction.expiresAt.getTime() <= now ||
		!timingSafeHexEqual(transaction.browserBindingHash, browserBindingHash)
	) {
		return null;
	}

	return transaction;
}

export function createOAuthBindingCookie(provider, bindingSecret, { secure = false, clear = false } = {}) {
	if (!["google", "github"].includes(provider)) {
		throw new TypeError("Unsupported OAuth provider");
	}

	const value = clear ? "" : encodeURIComponent(bindingSecret);
	const maxAge = clear ? 0 : OAUTH_TRANSACTION_TTL_SECONDS;
	const parts = [
		`oauth_${provider}_binding=${value}`,
		`Path=/api/auth/${provider}/callback`,
		"HttpOnly",
		"SameSite=Lax",
		`Max-Age=${maxAge}`,
	];
	if (secure) parts.push("Secure");
	return parts.join("; ");
}

export async function findOrCreateOAuthUser(
	User,
	{ provider, providerId, email, fullName, avatar },
) {
	if (!["google", "github"].includes(provider) || !providerId) {
		throw new TypeError("Valid OAuth provider identity is required");
	}

	const providerIdField = provider === "google" ? "googleId" : "githubId";
	const normalizedProviderId = String(providerId);
	const existingUser = await User.findOne({ [providerIdField]: normalizedProviderId });
	if (existingUser) return existingUser;

	return User.create({
		email,
		[providerIdField]: normalizedProviderId,
		authProvider: provider,
		role: "participant",
		profile: { fullName, avatar },
	});
}

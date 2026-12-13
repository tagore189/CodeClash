import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const CSRF_TOKEN_TTL_SECONDS = 15 * 60;

function base64UrlEncode(value) {
	return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value) {
	return Buffer.from(value, "base64url").toString("utf8");
}

function timingSafeTextEqual(left, right) {
	if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) {
		return false;
	}
	const leftBuffer = Buffer.from(left, "utf8");
	const rightBuffer = Buffer.from(right, "utf8");
	return timingSafeEqual(leftBuffer, rightBuffer);
}

export function createCsrfUtilities(secret, { ttlSeconds = CSRF_TOKEN_TTL_SECONDS } = {}) {
	if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
		throw new TypeError("A 32-byte CSRF signing secret is required");
	}
	if (!Number.isInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 60 * 60) {
		throw new RangeError("CSRF lifetime must be from 60 seconds to one hour");
	}

	function sign(context, now = Date.now()) {
		if (typeof context !== "string" || context.length < 32 || context.length > 128) {
			throw new TypeError("A valid CSRF context is required");
		}
		const payload = {
			v: 1,
			n: randomBytes(32).toString("base64url"),
			c: context,
			exp: Math.floor(now / 1000) + ttlSeconds,
		};
		const encodedPayload = base64UrlEncode(JSON.stringify(payload));
		const signature = createHmac("sha256", secret).update(encodedPayload).digest("base64url");
		return `${encodedPayload}.${signature}`;
	}

	function verify(token, context, now = Date.now()) {
		if (
			typeof token !== "string" ||
			typeof context !== "string" ||
			token.length > 4096
		) {
			return false;
		}
		const separator = token.indexOf(".");
		if (separator < 1 || separator !== token.lastIndexOf(".")) return false;
		const encodedPayload = token.slice(0, separator);
		const signature = token.slice(separator + 1);
		const expectedSignature = createHmac("sha256", secret)
			.update(encodedPayload)
			.digest("base64url");
		if (!timingSafeTextEqual(signature, expectedSignature)) return false;

		try {
			const payload = JSON.parse(base64UrlDecode(encodedPayload));
			return payload?.v === 1 &&
				typeof payload.n === "string" &&
				payload.n.length === 43 &&
				typeof payload.c === "string" &&
				timingSafeTextEqual(payload.c, context) &&
				Number.isInteger(payload.exp) &&
				payload.exp > Math.floor(now / 1000);
		} catch {
			return false;
		}
	}

	return Object.freeze({ sign, verify });
}

export function isSafeHttpMethod(method) {
	return ["GET", "HEAD", "OPTIONS"].includes(String(method).toUpperCase());
}

export function validateRequestOrigin(req, trustedOrigins, { allowMissing = false } = {}) {
	const allowed = new Set(trustedOrigins);
	const origin = req.headers?.origin;
	if (typeof origin === "string" && origin.length > 0) {
		return origin.length <= 2048 && allowed.has(origin);
	}

	const referer = req.headers?.referer;
	if (typeof referer !== "string" || referer.length === 0) return allowMissing;
	if (referer.length > 2048) return false;
	try {
		const parsed = new URL(referer);
		return allowed.has(parsed.origin) && !parsed.search && !parsed.hash;
	} catch {
		return false;
	}
}

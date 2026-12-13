const COOKIE_NAME_PATTERN = /^[!#$%&'*+-.^_`|~0-9A-Za-z]+$/;
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_.-]+$/;
const CLEAR_COOKIE_EXPIRES = "Thu, 01 Jan 1970 00:00:00 GMT";
const MAX_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export function parseCookieHeader(header) {
	if (header === undefined || header === null || header === "") return new Map();
	if (typeof header !== "string") {
		throw new TypeError("Cookie header must be a string");
	}

	const cookies = new Map();
	for (const part of header.split(";")) {
		const separator = part.indexOf("=");
		if (separator < 1) continue;

		const name = part.slice(0, separator).trim();
		const encodedValue = part.slice(separator + 1).trim();
		if (!COOKIE_NAME_PATTERN.test(name)) continue;
		if (cookies.has(name)) {
			throw new TypeError(`Duplicate cookie named ${name}`);
		}
		cookies.set(name, decodeURIComponent(encodedValue));
	}
	return cookies;
}

export function createSessionCookieUtilities(config) {
	if (
		!config ||
		typeof config.isProduction !== "boolean" ||
		!Number.isInteger(config.sessionTtlSeconds) ||
		config.sessionTtlSeconds < 1 ||
		config.sessionTtlSeconds > MAX_SESSION_TTL_SECONDS ||
		typeof config.allowInsecureDevelopmentCookies !== "boolean"
	) {
		throw new TypeError("Valid session cookie configuration is required");
	}
	if (config.isProduction && config.allowInsecureDevelopmentCookies) {
		throw new Error("Production session cookies must always use Secure");
	}
	if (
		config.allowInsecureDevelopmentCookies &&
		config.nodeEnv !== "development"
	) {
		throw new Error("Insecure session cookies are allowed only in development");
	}

	const name = config.isProduction
		? "__Host-codeclash_session"
		: "codeclash_session";
	const secure = config.isProduction || !config.allowInsecureDevelopmentCookies;

	function formatAttributes(maxAge, expires) {
		const attributes = [
			`Max-Age=${maxAge}`,
			`Expires=${expires}`,
			"Path=/",
			"HttpOnly",
			"SameSite=Lax",
		];
		if (secure) attributes.push("Secure");
		return attributes.join("; ");
	}

	function serialize(token, { maxAgeSeconds = config.sessionTtlSeconds, now = new Date() } = {}) {
		if (
			typeof token !== "string" ||
			token.length === 0 ||
			token.length > 8192 ||
			!SESSION_TOKEN_PATTERN.test(token)
		) {
			throw new TypeError("A valid signed session token is required");
		}
		if (
			!Number.isInteger(maxAgeSeconds) ||
			maxAgeSeconds < 1 ||
			maxAgeSeconds > config.sessionTtlSeconds
		) {
			throw new RangeError("Cookie lifetime must be positive and no longer than the session lifetime");
		}
		if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
			throw new TypeError("A valid cookie issuance time is required");
		}

		const expires = new Date(now.getTime() + maxAgeSeconds * 1000).toUTCString();
		return `${name}=${encodeURIComponent(token)}; ${formatAttributes(maxAgeSeconds, expires)}`;
	}

	function appendCookie(res, value) {
		if (!res || typeof res.append !== "function") {
			throw new TypeError("An Express response with append() is required");
		}
		res.append("Set-Cookie", value);
	}

	return Object.freeze({
		name,
		parse: parseCookieHeader,
		read(req) {
			const token = parseCookieHeader(req?.headers?.cookie).get(name);
			return token || null;
		},
		serialize,
		issue(res, token, options) {
			appendCookie(res, serialize(token, options));
		},
		clear(res) {
			appendCookie(
				res,
				`${name}=; ${formatAttributes(0, CLEAR_COOKIE_EXPIRES)}`,
			);
		},
	});
}

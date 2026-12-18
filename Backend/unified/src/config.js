import { randomBytes } from "node:crypto";
import { isIP } from "node:net";
import proxyaddr from "proxy-addr";

const DEVELOPMENT_CORS_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

const WEAK_JWT_SECRETS = new Set([
  "secret",
  "password",
  "changeme",
  "change-me",
  "dev_secret_change_me",
  "replace-with-a-long-random-secret",
]);

const PRODUCTION_JWT_PLACEHOLDER_PATTERN =
  /change[-_ ]?me|replace[-_ ]?me|your[-_ ]?secret|example[-_ ]?secret|test[-_ ]?secret|unique-random-secret/i;
const PLACEHOLDER_PATTERN = /<|>|placeholder|replace|your[-_ ]|example/i;

function isLoopbackHost(hostname) {
  return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname.toLowerCase());
}

function configurationError(variable, reason) {
  throw new Error(`Invalid configuration for ${variable}: ${reason}`);
}

function parseMongoUri(value, isProduction) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    configurationError("MONGO_URI", "must be a valid MongoDB URI");
  }

  if (
    !["mongodb:", "mongodb+srv:"].includes(parsed.protocol) ||
    !parsed.hostname
  ) {
    configurationError("MONGO_URI", "must use mongodb:// or mongodb+srv://");
  }

  if (
    isProduction &&
    isLoopbackHost(parsed.hostname)
  ) {
    configurationError("MONGO_URI", "must not target localhost in production");
  }

  return value;
}

function parseCorsOrigins(value, nodeEnv) {
  const isProduction = nodeEnv === "production";
  const configuredOrigins = value
    ? value.split(",").map((origin) => origin.trim())
    : isProduction
      ? []
      : DEVELOPMENT_CORS_ORIGINS;

  if (configuredOrigins.length === 0 || configuredOrigins.some((origin) => !origin)) {
    configurationError("CORS_ORIGINS", "must contain one or more origins");
  }

  const origins = configuredOrigins.map((origin) => {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      configurationError("CORS_ORIGINS", "must contain valid HTTP(S) origins");
    }

    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.origin !== origin ||
      origin === "*"
    ) {
      configurationError("CORS_ORIGINS", "must contain exact HTTP(S) origins");
    }

    if (
      isProduction &&
      (parsed.protocol !== "https:" ||
        isLoopbackHost(parsed.hostname))
    ) {
      configurationError("CORS_ORIGINS", "production origins must use HTTPS and must not be localhost");
    }

    return parsed.origin;
  });

  return [...new Set(origins)];
}

function parseExecutablePreviewOrigin(value, nodeEnv) {
  const isProduction = nodeEnv === "production";
  const origin = (value || (isProduction ? "" : "http://127.0.0.1:4174")).trim();
  if (!origin) {
    configurationError("EXECUTABLE_PREVIEW_ORIGIN", "is required in production");
  }
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    configurationError("EXECUTABLE_PREVIEW_ORIGIN", "must be an exact HTTP(S) origin");
  }
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.origin !== origin ||
    (isProduction && (parsed.protocol !== "https:" || isLoopbackHost(parsed.hostname)))
  ) {
    configurationError(
      "EXECUTABLE_PREVIEW_ORIGIN",
      "must be an exact HTTPS origin outside loopback in production",
    );
  }
  return parsed.origin;
}

function parseImageStorageConfiguration(env, nodeEnv) {
  const provider = (env.IMAGE_STORAGE_PROVIDER || (nodeEnv === "production" ? "cloudinary" : "local")).trim();
  if (!["local", "cloudinary"].includes(provider)) {
    configurationError("IMAGE_STORAGE_PROVIDER", "must be local or cloudinary");
  }
  if (nodeEnv === "production" && provider !== "cloudinary") {
    configurationError("IMAGE_STORAGE_PROVIDER", "production requires cloudinary; local storage is ephemeral");
  }

  const cloudinary = Object.freeze({
    cloudName: (env.CLOUDINARY_CLOUD_NAME || "").trim(),
    apiKey: (env.CLOUDINARY_API_KEY || "").trim(),
    apiSecret: (env.CLOUDINARY_API_SECRET || "").trim(),
  });
  const supplied = Object.values(cloudinary).filter(Boolean).length;
  if (provider === "cloudinary" && (supplied !== 3 || Object.values(cloudinary).some((part) => !part))) {
    configurationError("CLOUDINARY_CLOUD_NAME/CLOUDINARY_API_KEY/CLOUDINARY_API_SECRET", "are required when Cloudinary storage is selected");
  }
  return Object.freeze({ provider, cloudinary });
}

function parseTrustedProxyCidrs(value) {
  const entries = (value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (entries.length > 20) {
    configurationError("TRUSTED_PROXY_CIDRS", "may contain at most 20 trusted proxy networks");
  }

  for (const entry of entries) {
    const [address, prefixText, extra] = entry.split("/");
    const version = isIP(address);
    const prefix = prefixText === undefined
      ? version === 4 ? 32 : 128
      : Number(prefixText);
    const minimumPrefix = version === 4 ? 16 : 32;
    const maximumPrefix = version === 4 ? 32 : 128;
    if (
      extra !== undefined ||
      version === 0 ||
      !Number.isInteger(prefix) ||
      prefix < minimumPrefix ||
      prefix > maximumPrefix
    ) {
      configurationError(
        "TRUSTED_PROXY_CIDRS",
        "must contain literal IPv4/IPv6 addresses or narrowly scoped CIDRs",
      );
    }
  }

  try {
    proxyaddr.compile(entries);
  } catch {
    configurationError("TRUSTED_PROXY_CIDRS", "contains an invalid proxy network");
  }

  return entries;
}

function parseOAuthCredentials(env, provider) {
  const prefix = `${provider}_`;
  const clientId = (env[`${prefix}CLIENT_ID`] || "").trim();
  const clientSecret = (env[`${prefix}CLIENT_SECRET`] || "").trim();
  const redirectUri = (env[`${prefix}REDIRECT_URI`] || "").trim();

  if (Boolean(clientId) !== Boolean(clientSecret)) {
    configurationError(
      `${provider}_CLIENT_ID and ${provider}_CLIENT_SECRET`,
      "must either both be configured or both be empty",
    );
  }

  if (!clientId) {
    if (redirectUri) {
      configurationError(`${prefix}REDIRECT_URI`, "must not be configured while OAuth credentials are disabled");
    }
    return { enabled: false, clientId: "", clientSecret: "", redirectUri: "" };
  }

  if (
    PLACEHOLDER_PATTERN.test(clientId) ||
    PLACEHOLDER_PATTERN.test(clientSecret)
  ) {
    configurationError(`${provider}_CLIENT_ID and ${provider}_CLIENT_SECRET`, "must not be placeholders");
  }

  if (
    provider === "GOOGLE" &&
    !clientId.endsWith(".apps.googleusercontent.com")
  ) {
    configurationError("GOOGLE_CLIENT_ID", "must be a Google OAuth client ID");
  }

  if (!redirectUri) {
    configurationError(`${prefix}REDIRECT_URI`, "is required when OAuth is enabled");
  }

  let parsed;
  try {
    parsed = new URL(redirectUri);
  } catch {
    configurationError(`${prefix}REDIRECT_URI`, "must be an absolute HTTP(S) URL");
  }

  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.search ||
    parsed.hash ||
    parsed.username ||
    parsed.password
  ) {
    configurationError(`${prefix}REDIRECT_URI`, "must be an absolute HTTP(S) callback URL without query or fragment");
  }

  const expectedPath = provider === "GOOGLE"
    ? "/auth/google/callback"
    : "/auth/github/callback";
  if (parsed.pathname !== expectedPath) {
    configurationError(`${prefix}REDIRECT_URI`, `must use callback path ${expectedPath}`);
  }

  const isProduction = (env.NODE_ENV || "").trim() === "production";
  if (isProduction && parsed.protocol !== "https:") {
    configurationError(`${prefix}REDIRECT_URI`, "must use HTTPS in production");
  }
  if (!isProduction && parsed.protocol === "http:" && !isLoopbackHost(parsed.hostname)) {
    configurationError(`${prefix}REDIRECT_URI`, "may use HTTP only for a localhost development callback");
  }

  return { enabled: true, clientId, clientSecret, redirectUri };
}

function parseOptionalPositiveInteger(value, variable, defaultValue, maximum) {
  if (!(value || "").trim()) return defaultValue;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
    configurationError(variable, `must be an integer from 1 to ${maximum}`);
  }
  return parsed;
}

function parseProductArenaEnabled(env) {
  if (env.PRODUCT_ARENA_ENABLED === undefined) return false;
  const value = env.PRODUCT_ARENA_ENABLED;
  if (value === "true") return true;
  if (value === "false") return false;
  configurationError("PRODUCT_ARENA_ENABLED", "must be exactly true or false");
}

function parseRateLimitStore(value, nodeEnv) {
  const requested = (value || "").trim().toLowerCase();
  if (requested && !["memory", "mongodb"].includes(requested)) {
    configurationError("RATE_LIMIT_STORE", "must be memory or mongodb");
  }
  const store = requested || (nodeEnv === "production" ? "mongodb" : "memory");
  if (nodeEnv === "production" && store !== "mongodb") {
    configurationError("RATE_LIMIT_STORE", "production requires the shared MongoDB store");
  }
  return store;
}

function parseAllowInsecureDevelopmentCookies(env, nodeEnv) {
  const value = env.SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT;
  if (value === undefined) return false;
  if (value !== "true" && value !== "false") {
    configurationError("SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT", "must be exactly true or false");
  }
  if (value === "true" && nodeEnv !== "development") {
    configurationError("SESSION_COOKIE_ALLOW_HTTP_IN_DEVELOPMENT", "may be true only in development");
  }
  return value === "true";
}

function parseHttpSessionAuthEnabled(env, nodeEnv) {
  const value = env.HTTP_SESSION_AUTH_ENABLED;
  if (value === undefined) return false;
  if (value !== "true" && value !== "false") {
    configurationError("HTTP_SESSION_AUTH_ENABLED", "must be exactly true or false");
  }
  if (value === "true" && nodeEnv === "production") {
    configurationError("HTTP_SESSION_AUTH_ENABLED", "may not be enabled in production");
  }
  if (value === "true" && !["development", "test"].includes(nodeEnv)) {
    configurationError("HTTP_SESSION_AUTH_ENABLED", "may be enabled only in development or test");
  }
  return value === "true";
}

function parseAiConfiguration(env) {
  const provider = (env.PRODUCT_ARENA_AI_PROVIDER || "").trim().toLowerCase();
  if (provider && !["openai-compatible", "mock"].includes(provider)) {
    configurationError("PRODUCT_ARENA_AI_PROVIDER", "must be openai-compatible, mock, or empty");
  }
  const endpoint = (env.PRODUCT_ARENA_AI_ENDPOINT || "").trim();
  const apiKey = (env.PRODUCT_ARENA_AI_API_KEY || "").trim();
  if (provider === "openai-compatible" && (!endpoint || !apiKey)) {
    configurationError("PRODUCT_ARENA_AI_ENDPOINT and PRODUCT_ARENA_AI_API_KEY", "are required for openai-compatible AI");
  }
  if (endpoint) {
    let parsed;
    try { parsed = new URL(endpoint); } catch { configurationError("PRODUCT_ARENA_AI_ENDPOINT", "must be an absolute URL"); }
    if (!["https:", "http:"].includes(parsed.protocol) || parsed.search || parsed.hash || parsed.username || parsed.password) {
      configurationError("PRODUCT_ARENA_AI_ENDPOINT", "must be an absolute HTTP(S) URL without credentials or query/fragment");
    }
    if ((env.NODE_ENV || "").trim() === "production" && (parsed.protocol !== "https:" || isLoopbackHost(parsed.hostname))) {
      configurationError("PRODUCT_ARENA_AI_ENDPOINT", "must use HTTPS and must not target localhost in production");
    }
  }
  if (!provider && (endpoint || apiKey)) {
    configurationError("PRODUCT_ARENA_AI_PROVIDER", "is required when AI connection settings are supplied");
  }
  return Object.freeze({
    provider,
    endpoint,
    apiKey,
    timeoutMs: parseOptionalPositiveInteger(env.PRODUCT_ARENA_AI_TIMEOUT_MS, "PRODUCT_ARENA_AI_TIMEOUT_MS", 15000, 60000),
    maxRequestsPerHour: parseOptionalPositiveInteger(env.PRODUCT_ARENA_AI_MAX_REQUESTS_PER_HOUR, "PRODUCT_ARENA_AI_MAX_REQUESTS_PER_HOUR", 10, 100),
    maxEvaluationRequestsPerHour: parseOptionalPositiveInteger(env.PRODUCT_ARENA_AI_MAX_EVALUATION_REQUESTS_PER_HOUR, "PRODUCT_ARENA_AI_MAX_EVALUATION_REQUESTS_PER_HOUR", 20, 500),
    maxResponseBytes: parseOptionalPositiveInteger(env.PRODUCT_ARENA_AI_MAX_RESPONSE_BYTES, "PRODUCT_ARENA_AI_MAX_RESPONSE_BYTES", 250000, 1000000),
  });
}

function hasSequentialByteRun(bytes) {
  let increasingRun = 1;
  let decreasingRun = 1;

  for (let index = 1; index < bytes.length; index += 1) {
    increasingRun = bytes[index] === (bytes[index - 1] + 1) % 256
      ? increasingRun + 1
      : 1;
    decreasingRun = bytes[index] === (bytes[index - 1] + 255) % 256
      ? decreasingRun + 1
      : 1;

    if (increasingRun >= 12 || decreasingRun >= 12) {
      return true;
    }
  }

  return false;
}

function hasRepetitiveBytePattern(bytes) {
  let repeatedRun = 1;
  for (let index = 1; index < bytes.length; index += 1) {
    repeatedRun = bytes[index] === bytes[index - 1] ? repeatedRun + 1 : 1;
    if (repeatedRun >= 12) {
      return true;
    }
  }

  for (let period = 1; period <= 8; period += 1) {
    if (bytes.every((byte, index) => byte === bytes[index % period])) {
      return true;
    }
  }

  return false;
}

function validateJwtSecret(secret, isProduction) {
  if (!isProduction) {
    if (
      Buffer.byteLength(secret, "utf8") < 32 ||
      WEAK_JWT_SECRETS.has(secret.toLowerCase()) ||
      new Set(secret).size < 16 ||
      /^(?:([A-Za-z0-9]{1,4}))\1+$/.test(secret)
    ) {
      configurationError("JWT_SECRET", "must be at least 32 bytes and not a known weak/default value");
    }
    return;
  }

  if (
    PRODUCTION_JWT_PLACEHOLDER_PATTERN.test(secret) ||
    WEAK_JWT_SECRETS.has(secret.toLowerCase()) ||
    !/^[A-Za-z0-9_-]{43}$/.test(secret)
  ) {
    configurationError(
      "JWT_SECRET",
      "must be a 32-byte cryptographic secret encoded as unpadded base64url",
    );
  }

  const secretBytes = Buffer.from(secret, "base64url");
  if (
    secretBytes.length !== 32 ||
    secretBytes.toString("base64url") !== secret ||
    hasSequentialByteRun(secretBytes) ||
    hasRepetitiveBytePattern(secretBytes)
  ) {
    configurationError(
      "JWT_SECRET",
      "must be a 32-byte cryptographic secret encoded as unpadded base64url",
    );
  }
}

export function createConfig(env = process.env) {
  const nodeEnv = (env.NODE_ENV || "").trim();
  if (!["development", "test", "production"].includes(nodeEnv)) {
    configurationError("NODE_ENV", "must be development, test, or production");
  }

  const isProduction = nodeEnv === "production";
  const requiredProductionVariables = [
    "MONGO_URI",
    "JWT_SECRET",
    "CORS_ORIGINS",
  ];
  const missingVariables = isProduction
    ? requiredProductionVariables.filter((name) => !(env[name] || "").trim())
    : [];
  if (missingVariables.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${missingVariables.join(", ")}`,
    );
  }

  const mongoUri = (env.MONGO_URI || "").trim() ||
    (isProduction ? "" : "mongodb://127.0.0.1:27017/codeclash");
  if (mongoUri) {
    parseMongoUri(mongoUri, isProduction);
  }

  let jwtSecret = (env.JWT_SECRET || "").trim();
  if (!jwtSecret) {
    if (isProduction) {
      configurationError("JWT_SECRET", "is required in production");
    }
    jwtSecret = randomBytes(32).toString("base64url");
  }
  validateJwtSecret(jwtSecret, isProduction);

  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    configurationError("PORT", "must be an integer from 1 to 65535");
  }

  const productArenaEnabled = parseProductArenaEnabled(env);
  const sessionTtlSeconds = parseOptionalPositiveInteger(
    env.SESSION_TTL_SECONDS,
    "SESSION_TTL_SECONDS",
    86400,
    604800,
  );
  const allowInsecureDevelopmentCookies = parseAllowInsecureDevelopmentCookies(env, nodeEnv);
  const httpSessionAuthEnabled = parseHttpSessionAuthEnabled(env, nodeEnv);
  const apiRateLimitWindowMs = parseOptionalPositiveInteger(
    env.API_RATE_LIMIT_WINDOW_MS,
    "API_RATE_LIMIT_WINDOW_MS",
    900000,
    3600000,
  );
  const apiRateLimitMaxRequests = parseOptionalPositiveInteger(
    env.API_RATE_LIMIT_MAX_REQUESTS,
    "API_RATE_LIMIT_MAX_REQUESTS",
    10000,
    50000,
  );
  const loginRateLimitWindowMs = parseOptionalPositiveInteger(
    env.LOGIN_RATE_LIMIT_WINDOW_MS,
    "LOGIN_RATE_LIMIT_WINDOW_MS",
    900000,
    86400000,
  );
  const loginRateLimitMaxFailures = parseOptionalPositiveInteger(
    env.LOGIN_RATE_LIMIT_MAX_FAILURES,
    "LOGIN_RATE_LIMIT_MAX_FAILURES",
    10,
    1000,
  );
  const loginIpRateLimitMaxFailures = parseOptionalPositiveInteger(
    env.LOGIN_IP_RATE_LIMIT_MAX_FAILURES,
    "LOGIN_IP_RATE_LIMIT_MAX_FAILURES",
    300,
    50000,
  );
  const registrationRateLimitWindowMs = parseOptionalPositiveInteger(
    env.REGISTRATION_RATE_LIMIT_WINDOW_MS,
    "REGISTRATION_RATE_LIMIT_WINDOW_MS",
    3600000,
    86400000,
  );
  const registrationRateLimitMaxAttempts = parseOptionalPositiveInteger(
    env.REGISTRATION_RATE_LIMIT_MAX_ATTEMPTS,
    "REGISTRATION_RATE_LIMIT_MAX_ATTEMPTS",
    3,
    100,
  );
  const registrationIpRateLimitMaxAttempts = parseOptionalPositiveInteger(
    env.REGISTRATION_IP_RATE_LIMIT_MAX_ATTEMPTS,
    "REGISTRATION_IP_RATE_LIMIT_MAX_ATTEMPTS",
    1200,
    50000,
  );
  const corsOrigins = parseCorsOrigins(env.CORS_ORIGINS, nodeEnv);
  const executablePreviewOrigin = parseExecutablePreviewOrigin(env.EXECUTABLE_PREVIEW_ORIGIN, nodeEnv);
  if (corsOrigins.includes(executablePreviewOrigin)) {
    configurationError("EXECUTABLE_PREVIEW_ORIGIN", "must use an origin separate from the application origins");
  }
  return Object.freeze({
    nodeEnv,
    isProduction,
    mongoUri,
    jwtSecret,
    port,
    rateLimitStore: parseRateLimitStore(env.RATE_LIMIT_STORE, nodeEnv),
    sessionTtlSeconds,
    allowInsecureDevelopmentCookies,
    httpSessionAuthEnabled,
    corsOrigins,
    executablePreviewOrigin,
    imageStorage: parseImageStorageConfiguration(env, nodeEnv),
    trustedProxyCidrs: parseTrustedProxyCidrs(env.TRUSTED_PROXY_CIDRS),
    apiRateLimitWindowMs,
    apiRateLimitMaxRequests,
    loginRateLimitWindowMs,
    loginRateLimitMaxFailures,
    loginIpRateLimitMaxFailures,
    registrationRateLimitWindowMs,
    registrationRateLimitMaxAttempts,
    registrationIpRateLimitMaxAttempts,
    googleOAuth: Object.freeze(parseOAuthCredentials(env, "GOOGLE")),
    githubOAuth: Object.freeze(parseOAuthCredentials(env, "GITHUB")),
    productArenaEnabled,
    productArenaAi: productArenaEnabled
      ? parseAiConfiguration(env)
      : Object.freeze({
          provider: "",
          endpoint: "",
          apiKey: "",
          timeoutMs: 15000,
          maxRequestsPerHour: 10,
          maxEvaluationRequestsPerHour: 20,
          maxResponseBytes: 250000,
        }),
    productArenaEvaluationWorker: Object.freeze({
      pollIntervalMs: parseOptionalPositiveInteger(env.PRODUCT_ARENA_WORKER_POLL_INTERVAL_MS, "PRODUCT_ARENA_WORKER_POLL_INTERVAL_MS", 5000, 300000),
      concurrency: parseOptionalPositiveInteger(env.PRODUCT_ARENA_WORKER_CONCURRENCY, "PRODUCT_ARENA_WORKER_CONCURRENCY", 2, 10),
      leaseMs: parseOptionalPositiveInteger(env.PRODUCT_ARENA_WORKER_LEASE_MS, "PRODUCT_ARENA_WORKER_LEASE_MS", 60000, 300000),
    }),
  });
}

let cachedConfig;

export function getConfig() {
  if (!cachedConfig) {
    cachedConfig = createConfig();
  }
  return cachedConfig;
}

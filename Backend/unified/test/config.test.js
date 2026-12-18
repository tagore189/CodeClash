import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createConfig } from "../src/config.js";

const validProductionConfig = () => ({
  NODE_ENV: "production",
  MONGO_URI: "mongodb+srv://cluster.mongodb.net/codeclash",
  JWT_SECRET: randomBytes(32).toString("base64url"),
  CORS_ORIGINS: "https://frontend.example.test",
  EXECUTABLE_PREVIEW_ORIGIN: "https://preview.example.test",
  IMAGE_STORAGE_PROVIDER: "cloudinary",
  CLOUDINARY_CLOUD_NAME: "test-cloud",
  CLOUDINARY_API_KEY: "test-key",
  CLOUDINARY_API_SECRET: "test-secret",
});

test("production configuration accepts valid isolated values", () => {
  const config = createConfig(validProductionConfig());

  assert.equal(config.nodeEnv, "production");
  assert.equal(config.isProduction, true);
  assert.equal(config.rateLimitStore, "mongodb");
  assert.deepEqual(config.corsOrigins, ["https://frontend.example.test"]);
  assert.equal(config.googleOAuth.enabled, false);
});

test("rate-limit storage uses MongoDB in production and rejects process-local production limits", () => {
  assert.equal(createConfig({ NODE_ENV: "test" }).rateLimitStore, "memory");
  assert.equal(
    createConfig({ NODE_ENV: "development", RATE_LIMIT_STORE: "mongodb" }).rateLimitStore,
    "mongodb",
  );
  assert.throws(
    () => createConfig({ ...validProductionConfig(), RATE_LIMIT_STORE: "memory" }),
    /production requires the shared MongoDB store/,
  );
  assert.throws(
    () => createConfig({ NODE_ENV: "test", RATE_LIMIT_STORE: "invalid" }),
    /RATE_LIMIT_STORE/,
  );
});

test("NODE_ENV is required and must be recognized", () => {
  assert.throws(() => createConfig({}), /NODE_ENV/);
  assert.throws(() => createConfig({ NODE_ENV: "staging" }), /NODE_ENV/);
});

test("each required production variable is enforced", () => {
  for (const variable of ["MONGO_URI", "JWT_SECRET", "CORS_ORIGINS"]) {
    const env = validProductionConfig();
    delete env[variable];
    assert.throws(() => createConfig(env), new RegExp(variable));
  }
});

test("production rejects the example JWT placeholder and common placeholders", () => {
  for (const secret of [
    "<unique-random-secret-at-least-32-bytes>",
    "change-me",
    "replace-me",
    "your-secret",
    "example-secret",
    "test-secret",
  ]) {
    assert.throws(
      () => createConfig({ ...validProductionConfig(), JWT_SECRET: secret }),
      /JWT_SECRET/,
    );
  }
});

test("production rejects the JWT_SECRET placeholder documented in .env.example", () => {
  assert.throws(
    () => createConfig({
      ...validProductionConfig(),
      JWT_SECRET: "<generate-a-32-byte-base64url-secret>",
    }),
    /JWT_SECRET/,
  );
});

test("production rejects empty, whitespace-only, and short JWT secrets", () => {
  const shortSecret = randomBytes(31).toString("base64url");
  const malformedSecret = `${randomBytes(32).toString("base64url").slice(0, 42)}!`;
  for (const secret of ["", "   ", shortSecret, malformedSecret]) {
    assert.throws(
      () => createConfig({ ...validProductionConfig(), JWT_SECRET: secret }),
      /JWT_SECRET/,
    );
  }
});

test("production rejects sequential and repetitive 32-byte material", () => {
  const sequentialSecret = Buffer.from(
    Array.from({ length: 32 }, (_, index) => index),
  ).toString("base64url");
  const repetitiveSecret = Buffer.alloc(32, 0x5a).toString("base64url");
  const repeatedPatternSecret = Buffer.from(
    Array.from({ length: 32 }, (_, index) => index % 4),
  ).toString("base64url");

  for (const secret of [sequentialSecret, repetitiveSecret, repeatedPatternSecret]) {
    assert.throws(
      () => createConfig({ ...validProductionConfig(), JWT_SECRET: secret }),
      /JWT_SECRET/,
    );
  }
});

test("production accepts a generated 32-byte base64url JWT secret", () => {
  const secret = randomBytes(32).toString("base64url");
  const config = createConfig({ ...validProductionConfig(), JWT_SECRET: secret });

  assert.equal(config.jwtSecret === secret, true);
});

test("production rejects localhost MongoDB and wildcard or insecure CORS origins", () => {
  assert.throws(
    () => createConfig({ ...validProductionConfig(), MONGO_URI: "mongodb://127.0.0.1:27017/codeclash" }),
    /MONGO_URI/,
  );
  assert.throws(
    () => createConfig({ ...validProductionConfig(), CORS_ORIGINS: "*" }),
    /CORS_ORIGINS/,
  );
  assert.throws(
    () => createConfig({ ...validProductionConfig(), CORS_ORIGINS: "http://frontend.example.test" }),
    /CORS_ORIGINS/,
  );
});

test("production requires an isolated HTTPS preview origin and Cloudinary image storage", () => {
  assert.throws(() => createConfig({ ...validProductionConfig(), EXECUTABLE_PREVIEW_ORIGIN: "http://127.0.0.1:4174" }), /EXECUTABLE_PREVIEW_ORIGIN/);
  assert.throws(() => createConfig({ ...validProductionConfig(), EXECUTABLE_PREVIEW_ORIGIN: "https://frontend.example.test" }), /separate from the application origins/);
  assert.throws(() => createConfig({ ...validProductionConfig(), IMAGE_STORAGE_PROVIDER: "local" }), /IMAGE_STORAGE_PROVIDER/);
  assert.throws(() => createConfig({ ...validProductionConfig(), CLOUDINARY_API_SECRET: "" }), /CLOUDINARY/);
});

test("OAuth credentials must be paired and non-placeholder when configured", () => {
  assert.throws(
    () => createConfig({ ...validProductionConfig(), GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com" }),
    /GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET/,
  );
  assert.throws(
    () => createConfig({
      ...validProductionConfig(),
      GOOGLE_CLIENT_ID: "your-google-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-only-secret-value",
    }),
    /GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET/,
  );

  const config = createConfig({
    ...validProductionConfig(),
    GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-only-google-client-secret",
    GOOGLE_REDIRECT_URI: "https://frontend.example.test/auth/google/callback",
  });
  assert.equal(config.googleOAuth.enabled, true);
});

test("enabled OAuth providers require fixed callback URIs on expected paths", () => {
  assert.throws(
    () => createConfig({
      ...validProductionConfig(),
      GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-only-google-secret",
    }),
    /GOOGLE_REDIRECT_URI/,
  );
  assert.throws(
    () => createConfig({
      ...validProductionConfig(),
      GITHUB_CLIENT_ID: "test-github-client",
      GITHUB_CLIENT_SECRET: "test-only-github-secret",
      GITHUB_REDIRECT_URI: "https://frontend.example.test/wrong/callback",
    }),
    /\/auth\/github\/callback/,
  );
});

test("production callback URIs require HTTPS and development allows only localhost HTTP", () => {
  assert.throws(
    () => createConfig({
      ...validProductionConfig(),
      GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-only-google-secret",
      GOOGLE_REDIRECT_URI: "http://frontend.example.test/auth/google/callback",
    }),
    /HTTPS/,
  );
  assert.throws(
    () => createConfig({
      NODE_ENV: "development",
      GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-only-google-secret",
      GOOGLE_REDIRECT_URI: "http://example.test/auth/google/callback",
    }),
    /localhost/,
  );
  assert.doesNotThrow(() => createConfig({
    NODE_ENV: "development",
    GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-only-google-secret",
    GOOGLE_REDIRECT_URI: "http://localhost:5173/auth/google/callback",
  }));
});

test("development config supplies local-only defaults without a fixed JWT secret", () => {
  const config = createConfig({ NODE_ENV: "development" });

  assert.equal(config.mongoUri, "mongodb://127.0.0.1:27017/codeclash");
  assert.equal(config.jwtSecret.length >= 32, true);
  assert.notEqual(config.jwtSecret, "dev_secret_change_me");
  assert.deepEqual(config.corsOrigins, [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ]);
});

test("development config still accepts generated secrets in its existing format", () => {
  const secret = randomBytes(32).toString("base64url");
  const config = createConfig({ NODE_ENV: "development", JWT_SECRET: secret });

  assert.equal(config.jwtSecret === secret, true);
});

test("development configured secrets are still strength-checked", () => {
  assert.throws(
    () => createConfig({ NODE_ENV: "development", JWT_SECRET: "short" }),
    /JWT_SECRET/,
  );
});

test("missing Product Arena flag defaults disabled", () => {
  const config = createConfig({ NODE_ENV: "development" });
  assert.equal(config.productArenaEnabled, false);
});

test("HTTP session authentication is disabled by default and rejected in production", () => {
  const development = createConfig({ NODE_ENV: "development" });
  assert.equal(development.httpSessionAuthEnabled, false);
  assert.throws(
    () => createConfig({
      ...validProductionConfig(),
      HTTP_SESSION_AUTH_ENABLED: "true",
    }),
    /HTTP_SESSION_AUTH_ENABLED/,
  );
});

test("HTTP session authentication requires an explicit isolated environment opt-in", () => {
  assert.equal(createConfig({
    NODE_ENV: "test",
    HTTP_SESSION_AUTH_ENABLED: "true",
  }).httpSessionAuthEnabled, true);
  assert.throws(
    () => createConfig({
      NODE_ENV: "development",
      HTTP_SESSION_AUTH_ENABLED: "invalid",
    }),
    /HTTP_SESSION_AUTH_ENABLED/,
  );
});

test("explicit false disables Product Arena without validating AI credentials", () => {
  const config = createConfig({
    NODE_ENV: "development",
    PRODUCT_ARENA_ENABLED: "false",
    PRODUCT_ARENA_AI_PROVIDER: "invalid-provider",
  });
  assert.equal(config.productArenaEnabled, false);
  assert.equal(config.productArenaAi.provider, "");
});

test("explicit true enables Product Arena and preserves AI validation", () => {
  const config = createConfig({
    NODE_ENV: "development",
    PRODUCT_ARENA_ENABLED: "true",
    PRODUCT_ARENA_AI_PROVIDER: "mock",
  });
  assert.equal(config.productArenaEnabled, true);
  assert.equal(config.productArenaAi.provider, "mock");
  assert.throws(
    () => createConfig({
      NODE_ENV: "development",
      PRODUCT_ARENA_ENABLED: "true",
      PRODUCT_ARENA_AI_PROVIDER: "invalid",
    }),
    /PRODUCT_ARENA_AI_PROVIDER/,
  );
});

test("invalid Product Arena flag values fail closed", () => {
  for (const value of ["", "TRUE", "False", "1", "yes", " true "]) {
    assert.throws(
      () => createConfig({ NODE_ENV: "development", PRODUCT_ARENA_ENABLED: value }),
      /PRODUCT_ARENA_ENABLED/,
    );
  }
});

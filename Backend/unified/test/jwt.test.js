import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import jwt from "jsonwebtoken";
import { createJwtService } from "../src/security/jwt.js";

const testSecret = randomBytes(32).toString("base64url");
const wrongTestSecret = randomBytes(32).toString("base64url");

test("JWT service preserves payload and one-day expiry", () => {
  const service = createJwtService(testSecret);
  const token = service.sign("test-user-id", "participant");
  const payload = service.verify(token);

  assert.equal(payload.id, "test-user-id");
  assert.equal(payload.role, "participant");
  assert.equal(payload.tokenVersion, undefined);
  assert.equal(payload.exp - payload.iat, 24 * 60 * 60);
  assert.equal(Object.hasOwn(payload, "iss"), false);
  assert.equal(Object.hasOwn(payload, "aud"), false);
});

test("JWT service includes a non-negative token version when provided", () => {
  const service = createJwtService("test-secret");
  const token = service.sign("test-user-id", "participant", 3);
  assert.equal(service.verify(token).tokenVersion, 3);
});

test("JWT verification rejects expired, malformed, and incorrectly signed tokens", () => {
  const service = createJwtService(testSecret);
  const expiredToken = jwt.sign(
    { id: "test-user-id", role: "participant" },
    testSecret,
    { algorithm: "HS256", expiresIn: -1 },
  );
  const wrongSecretToken = jwt.sign(
    { id: "test-user-id", role: "participant" },
    wrongTestSecret,
    { algorithm: "HS256", expiresIn: "1d" },
  );

  assert.throws(() => service.verify(expiredToken));
  assert.throws(() => service.verify("malformed-token"));
  assert.throws(() => service.verify(wrongSecretToken));
});

test("JWT verification rejects algorithms other than HS256", () => {
  const service = createJwtService(testSecret);
  const disallowedToken = jwt.sign(
    { id: "test-user-id", role: "participant" },
    testSecret,
    { algorithm: "HS384", expiresIn: "1d" },
  );

  assert.throws(() => service.verify(disallowedToken));
});

test("auth issuance and profile verification use the shared JWT service", async () => {
  const authSource = await readFile(new URL("../src/routes/auth.js", import.meta.url), "utf8");
  const profileSource = await readFile(new URL("../src/routes/profile.js", import.meta.url), "utf8");
  const middlewareSource = await readFile(new URL("../src/middleware/auth.js", import.meta.url), "utf8");

  assert.match(authSource, /import\s+\{\s*signToken\s*\}\s+from\s+["']\.\.\/security\/jwt\.js["']/);
  assert.match(profileSource, /import\s+\{\s*authenticateToken\s*\}\s+from\s+["']\.\.\/middleware\/auth\.js["']/);
  assert.match(middlewareSource, /import\s+\{\s*verifyToken\s*\}\s+from\s+["']\.\.\/security\/jwt\.js["']/);
  assert.doesNotMatch(authSource, /jwt\.sign\s*\(/);
  assert.doesNotMatch(profileSource, /jwt\.verify\s*\(/);
});

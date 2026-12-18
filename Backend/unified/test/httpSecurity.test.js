import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { createConfig } from "../src/config.js";
import { createUnifiedServer } from "../src/appServer.js";

const allowedOrigin = "http://127.0.0.1:5173";

function makeConfig(trustedProxyCidrs = [], apiRateLimitMaxRequests = 100) {
  return createConfig({
    NODE_ENV: "test",
    JWT_SECRET: randomBytes(32).toString("base64url"),
    CORS_ORIGINS: allowedOrigin,
    TRUSTED_PROXY_CIDRS: trustedProxyCidrs.join(","),
    API_RATE_LIMIT_MAX_REQUESTS: String(apiRateLimitMaxRequests),
  });
}

async function startTestServer(t, config) {
  const unified = createUnifiedServer({
    config,
    dependencies: {
      mountRoutes: false,
      disconnectDatabase: async () => {},
      onExit: () => {},
      extraRoutes(app) {
        app.get("/api/security-echo", (req, res) => res.json({ ip: req.ip }));
        app.get("/security-echo", (req, res) => res.json({ ip: req.ip }));
      },
    },
  });
  await new Promise((resolve) => unified.server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${unified.server.address().port}`;
  t.after(() => unified.shutDown("test"));
  return { unified, url };
}

test("HTTP security headers, exact-origin preflights, and API 429 responses are enforced", async (t) => {
  const { url } = await startTestServer(t, makeConfig([], 2));
  const first = await fetch(`${url}/api/security-echo`, {
    headers: { Origin: allowedOrigin, Connection: "close" },
  });
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("x-content-type-options"), "nosniff");
  assert.equal(first.headers.get("x-frame-options"), "DENY");
  assert.match(first.headers.get("x-request-id"), /^[0-9a-f-]{36}$/i);
  assert.equal(first.headers.get("access-control-allow-origin"), allowedOrigin);

  const allowedPreflight = await fetch(`${url}/api/security-echo`, {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "POST",
      Connection: "close",
    },
  });
  assert.equal(allowedPreflight.status, 204);

  const rejectedPreflight = await fetch(`${url}/api/security-echo`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://attacker.example",
      "Access-Control-Request-Method": "POST",
      Connection: "close",
    },
  });
  assert.equal(rejectedPreflight.status, 403);
  assert.equal((await rejectedPreflight.json()).code, "ORIGIN_REJECTED");

  assert.equal((await fetch(`${url}/api/security-echo`, {
    headers: { Origin: allowedOrigin, Connection: "close" },
  })).status, 200);
  const limited = await fetch(`${url}/api/security-echo`, {
    headers: { Origin: allowedOrigin, Connection: "close" },
  });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) >= 1);
  assert.equal((await limited.json()).code, "RATE_LIMITED");
});

test("forwarded client IPs are trusted only from configured proxy addresses", async (t) => {
  const trusted = await startTestServer(t, makeConfig(["127.0.0.1/32"]));
  const trustedResponse = await fetch(`${trusted.url}/security-echo`, {
    headers: { "X-Forwarded-For": "198.51.100.45", Connection: "close" },
  });
  assert.equal((await trustedResponse.json()).ip, "198.51.100.45");

  const untrusted = await startTestServer(t, makeConfig([]));
  const untrustedResponse = await fetch(`${untrusted.url}/security-echo`, {
    headers: { "X-Forwarded-For": "198.51.100.45", Connection: "close" },
  });
  assert.equal((await untrustedResponse.json()).ip, "127.0.0.1");
});

import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createUnifiedServer } from "../src/appServer.js";

async function startTestServer(productArenaEnabled, frontendDistPath, configOverrides = {}) {
  const unified = createUnifiedServer({
    config: {
      corsOrigins: ["http://localhost:5173"],
      productArenaEnabled,
      ...configOverrides,
    },
    dependencies: frontendDistPath ? { frontendDistPath } : {},
  });
  await new Promise((resolve) => unified.server.listen(0, "127.0.0.1", resolve));
  const address = unified.server.address();
  return {
    ...unified,
    url: `http://127.0.0.1:${address.port}`,
  };
}

async function closeTestServer(unified) {
  unified.io.disconnectSockets(true);
  await new Promise((resolve) => unified.io.close(() => resolve()));
}

test("disabled Product Arena blocks direct API access and exposes only an allowlisted feature flag", async (t) => {
  const unified = await startTestServer(false);
  t.after(() => closeTestServer(unified));

  const featureResponse = await fetch(`${unified.url}/api/config/features`);
  assert.equal(featureResponse.status, 200);
  const featureBody = await featureResponse.json();
  assert.deepEqual(featureBody, {
    success: true,
    data: {
      productArenaEnabled: false,
      httpSessionAuthEnabled: false,
      authenticationMode: "legacy-bearer",
      googleEnabled: false,
      githubEnabled: false,
      executablePreviewOrigin: null,
    },
  });
  assert.equal(Object.hasOwn(featureBody.data, "jwtSecret"), false);
  assert.equal(Object.hasOwn(featureBody.data, "mongoUri"), false);
  assert.equal(Object.hasOwn(featureBody.data, "productArenaAi"), false);

  const arenaResponse = await fetch(`${unified.url}/api/product-arena/challenges`);
  assert.equal(arenaResponse.status, 404);
  const arenaBody = await arenaResponse.json();
  assert.equal(arenaBody.code, "FEATURE_DISABLED");

  const healthResponse = await fetch(`${unified.url}/healthz`);
  assert.equal(healthResponse.status, 200);
  assert.deepEqual(await healthResponse.json(), { status: "ok" });
});

test("enabled Product Arena preserves route registration", async (t) => {
  const unified = await startTestServer(true);
  t.after(() => closeTestServer(unified));

  const featureResponse = await fetch(`${unified.url}/api/config/features`);
  const featureBody = await featureResponse.json();
  assert.equal(featureBody.data.productArenaEnabled, true);

  const arenaResponse = await fetch(`${unified.url}/api/product-arena/challenges/mine`);
  assert.equal(arenaResponse.status, 401);
});

test("production-mode same-origin serving preserves SPA, health, API, CORS, and HTTPS headers", async (t) => {
  const frontendDistPath = await mkdtemp(path.join(os.tmpdir(), "codeclash-spa-test-"));
  await writeFile(path.join(frontendDistPath, "index.html"), "<!doctype html><title>SPA fixture</title>");
  const origin = "https://codeclash.example.test";
  const unified = await startTestServer(false, frontendDistPath, {
    nodeEnv: "production",
    isProduction: true,
    executablePreviewOrigin: "https://preview.example.test",
    corsOrigins: [origin],
    trustedProxyCidrs: ["127.0.0.1/32"],
    rateLimitStore: "memory",
  });
  t.after(async () => {
    await closeTestServer(unified);
    await rm(frontendDistPath, { recursive: true, force: true });
  });

  const forwardedHttps = { "x-forwarded-proto": "https" };
  const rootResponse = await fetch(`${unified.url}/`, { headers: forwardedHttps });
  assert.equal(rootResponse.status, 200);
  assert.match(rootResponse.headers.get("content-type"), /text\/html/);
  assert.equal(rootResponse.headers.get("strict-transport-security"), "max-age=31536000");
  assert.equal(rootResponse.headers.get("x-content-type-options"), "nosniff");
  const csp = rootResponse.headers.get("content-security-policy");
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /frame-src https:\/\/preview\.example\.test/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
  assert.equal(rootResponse.headers.get("x-frame-options"), null);
  assert.match(await rootResponse.text(), /SPA fixture/);

  const routeResponse = await fetch(`${unified.url}/host`, { headers: forwardedHttps });
  assert.equal(routeResponse.status, 200);
  assert.match(await routeResponse.text(), /SPA fixture/);

  const healthResponse = await fetch(`${unified.url}/healthz`, { headers: forwardedHttps });
  assert.deepEqual(await healthResponse.json(), { status: "ok" });

  const featureResponse = await fetch(`${unified.url}/api/config/features`, {
    headers: { ...forwardedHttps, origin },
  });
  assert.equal(featureResponse.headers.get("access-control-allow-origin"), origin);
  assert.equal(featureResponse.headers.get("access-control-allow-credentials"), "true");

  const missingApiResponse = await fetch(`${unified.url}/api/not-a-route`, { headers: forwardedHttps });
  assert.equal(missingApiResponse.status, 404);
  assert.equal((await missingApiResponse.json()).code, "NOT_FOUND");
});

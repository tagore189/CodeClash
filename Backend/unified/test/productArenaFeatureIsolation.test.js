import assert from "node:assert/strict";
import test from "node:test";
import { createUnifiedServer } from "../src/appServer.js";

async function startTestServer(productArenaEnabled) {
  const unified = createUnifiedServer({
    config: {
      corsOrigins: ["http://localhost:5173"],
      productArenaEnabled,
    },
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
    },
  });
  assert.equal(Object.hasOwn(featureBody.data, "jwtSecret"), false);
  assert.equal(Object.hasOwn(featureBody.data, "mongoUri"), false);
  assert.equal(Object.hasOwn(featureBody.data, "productArenaAi"), false);

  const arenaResponse = await fetch(`${unified.url}/api/product-arena/challenges`);
  assert.equal(arenaResponse.status, 404);
  const arenaBody = await arenaResponse.json();
  assert.equal(arenaBody.code, "FEATURE_DISABLED");

  const coreResponse = await fetch(`${unified.url}/`);
  assert.equal(coreResponse.status, 200);
  const coreBody = await coreResponse.json();
  assert.equal(coreBody.status, "ok");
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

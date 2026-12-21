import assert from "node:assert/strict";
import test from "node:test";
import {
  getFeatureConfig,
  getProductArenaRouteState,
  loadFeatureConfig,
} from "../src/featureConfig.js";
import { getProductChallenges } from "../src/api/productArena.js";

test("Product Arena stays unresolved/disabled until configuration resolves", () => {
  assert.equal(getProductArenaRouteState({ resolved: false, productArenaEnabled: false }), "loading");
  assert.equal(getFeatureConfig().productArenaEnabled, false);
});

test("disabled runtime configuration hides and blocks Product Arena routes", async () => {
  await loadFeatureConfig({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ data: { productArenaEnabled: false } }),
    }),
  });
  assert.equal(getFeatureConfig().resolved, true);
  assert.equal(getFeatureConfig().productArenaEnabled, false);
  assert.equal(getProductArenaRouteState(), "disabled");
});

test("configuration failure leaves Product Arena disabled", async () => {
  await loadFeatureConfig({
    fetchImpl: async () => {
      throw new Error("network unavailable");
    },
  });
  assert.deepEqual(getFeatureConfig(), {
    resolved: true,
    productArenaEnabled: false,
    httpSessionAuthEnabled: false,
    authenticationMode: null,
    executablePreviewOrigin: null,
  });
});

test("enabled runtime configuration restores Product Arena access", async () => {
  await loadFeatureConfig({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ data: { productArenaEnabled: true } }),
    }),
  });
  assert.equal(getFeatureConfig().productArenaEnabled, true);
  assert.equal(getProductArenaRouteState(), "enabled");
});

test("disabled runtime configuration does not make Product Arena API requests", async () => {
  await loadFeatureConfig({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ data: { productArenaEnabled: false } }),
    }),
  });
  await assert.rejects(
    () => getProductChallenges(),
    /Product Arena is unavailable/,
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import { fetchVerifiedIdentity } from "../src/context/authDisplayApi.js";
import { getDashboardNavigation } from "../src/layouts/dashboardNavigation.js";

test("dashboard navigation exposes only supported role routes", () => {
  assert.deepEqual(getDashboardNavigation("participant").map(({ label, to }) => [label, to]), [
    ["Challenges", "/prompt"], ["Battle Arena", "/arena"], ["My progress", "/performance"], ["Leaderboard", "/leaderboard"], ["Profile", "/profile"],
  ]);
  assert.deepEqual(getDashboardNavigation("host").map(({ label, to }) => [label, to]), [
    ["Host dashboard", "/host"], ["Challenges", "/prompt"], ["Battle Arena", "/arena"], ["Live monitoring", "/monitor"],
    ["Results and grading", "/leaderboard/host"], ["Profile", "/profile"],
  ]);
  assert.deepEqual(getDashboardNavigation("admin"), []);
  assert.deepEqual(getDashboardNavigation(null), []);
});

test("display identity comes from /api/auth/me and uses existing bearer credentials", async () => {
  let request;
  const user = { id: "synthetic-1", role: "participant", username: "Ada" };
  const identity = await fetchVerifiedIdentity({
    headers: { Authorization: "Bearer synthetic-token" },
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, json: async () => ({ user }) };
    },
  });
  assert.equal(identity, user);
  assert.equal(request.url, "/api/auth/me");
  assert.equal(request.options.credentials, "include");
  assert.equal(request.options.headers.Authorization, "Bearer synthetic-token");
});

test("unauthorized responses become anonymous and malformed/server failures stay errors", async () => {
  const unauthorized = await fetchVerifiedIdentity({ fetchImpl: async () => ({ ok: false, status: 401 }) });
  assert.equal(unauthorized, null);
  await assert.rejects(() => fetchVerifiedIdentity({ fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ user: { id: "1" } }) }) }), /Invalid current identity response/);
  await assert.rejects(() => fetchVerifiedIdentity({ fetchImpl: async () => ({ ok: false, status: 500 }) }), /Unable to verify current identity/);
});

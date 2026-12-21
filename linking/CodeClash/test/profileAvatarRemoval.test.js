import assert from "node:assert/strict";
import test from "node:test";
import { deleteProfileAvatar } from "../src/lib/profile.js";
import { setCsrfToken } from "../src/api/csrf.js";

const avatarUrl = "/api/profile/avatar";

function installMocks() {
  setCsrfToken("test-csrf-token");
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => (key === "token" ? "test-bearer-token" : null),
  };
  return { originalFetch, originalLocalStorage };
}

function restoreMocks(originalFetch, originalLocalStorage) {
  globalThis.fetch = originalFetch;
  setCsrfToken(null);
  if (originalLocalStorage === undefined) {
    delete globalThis.localStorage;
  } else {
    globalThis.localStorage = originalLocalStorage;
  }
}

test("deleteProfileAvatar issues an authenticated, CSRF-protected DELETE and resolves on success", async (t) => {
  let captured;
  const { originalFetch, originalLocalStorage } = installMocks();
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return {
      ok: true,
      status: 200,
      json: async () => ({ message: "Profile picture deleted successfully" }),
    };
  };
  t.after(() => restoreMocks(originalFetch, originalLocalStorage));

  const result = await deleteProfileAvatar();

  assert.equal(result.message, "Profile picture deleted successfully");
  assert.equal(captured.url, avatarUrl);
  assert.equal(captured.options.method, "DELETE");
  assert.equal(captured.options.credentials, "include");
  assert.equal(captured.options.headers["X-CSRF-Token"], "test-csrf-token");
  assert.equal(captured.options.headers.Authorization, "Bearer test-bearer-token");
});

test("deleteProfileAvatar propagates backend errors", async (t) => {
  const { originalFetch, originalLocalStorage } = installMocks();
  globalThis.fetch = async () => ({
    ok: false,
    status: 404,
    json: async () => ({ error: "Profile not found" }),
  });
  t.after(() => restoreMocks(originalFetch, originalLocalStorage));

  await assert.rejects(deleteProfileAvatar(), /Profile not found/);
});

test("deleteProfileAvatar treats non-ok without a body as a generic failure", async (t) => {
  const { originalFetch, originalLocalStorage } = installMocks();
  globalThis.fetch = async () => ({
    ok: false,
    status: 500,
    json: async () => {
      throw new Error("no body");
    },
  });
  t.after(() => restoreMocks(originalFetch, originalLocalStorage));

  await assert.rejects(deleteProfileAvatar(), /Failed to remove avatar/);
});

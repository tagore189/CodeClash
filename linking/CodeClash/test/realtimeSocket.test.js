import assert from "node:assert/strict";
import test from "node:test";
import { buildSocketOptions } from "../src/api/realtimeSocket.js";

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
  };
}

test("legacy bearer socket options preserve bearer handshake credentials", () => {
  const options = buildSocketOptions({
    resolved: true,
    authenticationMode: "legacy-bearer",
  }, memoryStorage({ token: "legacy.jwt" }));
  assert.deepEqual(options, {
    auth: { token: "legacy.jwt" },
    withCredentials: true,
    reconnection: true,
  });
});

test("cookie socket options never populate handshake auth or expose a session JWT", () => {
  const options = buildSocketOptions({
    resolved: true,
    authenticationMode: "session-cookie",
  }, memoryStorage({ token: "must-not-be-used" }));
  assert.deepEqual(options, {
    auth: {},
    withCredentials: true,
    reconnection: true,
  });
});

test("unresolved and unavailable runtime configuration fail closed", () => {
  assert.equal(buildSocketOptions({
    resolved: false,
    authenticationMode: null,
  }), null);
  assert.equal(buildSocketOptions({
    resolved: true,
    authenticationMode: null,
  }), null);
});

test("legacy mode requires a bearer token and cookie mode does not read storage", () => {
  assert.equal(buildSocketOptions({
    resolved: true,
    authenticationMode: "legacy-bearer",
  }, memoryStorage()), null);
  assert.deepEqual(buildSocketOptions({
    resolved: true,
    authenticationMode: "session-cookie",
  }, memoryStorage()), {
    auth: {},
    withCredentials: true,
    reconnection: true,
  });
});

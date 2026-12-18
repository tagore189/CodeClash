import assert from "node:assert/strict";
import test from "node:test";
import { SocketSessionRegistry } from "../src/security/socketSessionRegistry.js";

test("socket authorization revalidation times out closed", async (t) => {
  const registry = new SocketSessionRegistry({
    revalidationIntervalMs: 1,
    revalidationTimeoutMs: 5,
  });
  let disconnectCount = 0;
  const socket = {
    emit() {},
    disconnect() {
      disconnectCount += 1;
      registry.unregister(socket);
    },
  };
  registry.register(socket, {
    sessionIdHash: "synthetic-session",
    revalidate: () => new Promise(() => {}),
  });
  t.after(() => registry.clear());

  await new Promise((resolve) => setTimeout(resolve, 25));

  assert.equal(disconnectCount, 1);
  assert.equal(registry.size(), 0);
});

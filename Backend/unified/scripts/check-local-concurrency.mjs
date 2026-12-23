// Bounded loopback rehearsal with synthetic identities. No remote target is accepted.
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { io } from "../../../linking/CodeClash/node_modules/socket.io-client/build/esm/index.js";
import { once } from "node:events";
Object.assign(process.env, { NODE_ENV: "test", RATE_LIMIT_STORE: "memory", PRODUCT_ARENA_ENABLED: "false",
  CORS_ORIGINS: "http://localhost:5173", HTTP_SESSION_AUTH_ENABLED: "true", JWT_SECRET: randomBytes(32).toString("base64url") });
const { createUnifiedServer } = await import("../src/appServer.js");
const { getConfig } = await import("../src/config.js");
const config = getConfig();
const unified = createUnifiedServer({ config, dependencies: {
  lookupSession: async token => ({
    user: { _id: token, role: "participant" },
    session: { sessionIdHash: token, expiresAt: new Date(Date.now() + 60000) },
  }),
} });
const clients = [];
try {
  unified.server.listen(0, "127.0.0.1");
  await once(unified.server, "listening");
  const origin = "http://127.0.0.1:" + unified.server.address().port;
  await Promise.all(Array.from({length: 20}, async () => {
    const client = io(origin, { transports: ["websocket"], forceNew: true, reconnection: false,
      extraHeaders: { Origin: config.corsOrigins[0], Cookie: "codeclash_session=" + randomBytes(32).toString("hex") } });
    clients.push(client);
    await Promise.race([once(client, "connect", { signal: AbortSignal.timeout(5000) }), once(client, "connect_error").then(([err]) => { throw err; })]);
    for (let i = 0; i < 5; i++) {
      const response = await fetch(origin + "/api/config/features");
      assert.equal((await response.json()).data.authenticationMode, "session-cookie");
    }
  }));
  assert.equal(clients.filter(c => c.connected).length, 20);
  console.log("100 local feature requests and 20 concurrent synthetic session sockets passed.");
} finally {
  clients.forEach(client => client.close());
  unified.io.disconnectSockets(true);
  await new Promise(resolve => unified.io.close(resolve));
}

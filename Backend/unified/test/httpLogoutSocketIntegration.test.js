import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import { io as createSocketClient } from "../../../linking/CodeClash/node_modules/socket.io-client/build/esm/index.js";
import { assertIsolatedSessionMongoTarget } from "./sessionIntegrationTarget.js";

process.env.NODE_ENV = "test";
process.env.HTTP_SESSION_AUTH_ENABLED = "true";
process.env.PRODUCT_ARENA_ENABLED = "false";
process.env.JWT_SECRET = randomBytes(32).toString("base64url");
process.env.CORS_ORIGINS = "http://127.0.0.1:5173";
process.env.GOOGLE_CLIENT_ID = "";
process.env.GOOGLE_CLIENT_SECRET = "";
process.env.GOOGLE_REDIRECT_URI = "";
process.env.GITHUB_CLIENT_ID = "";
process.env.GITHUB_CLIENT_SECRET = "";
process.env.GITHUB_REDIRECT_URI = "";

const mongoUri = process.env.CODECLASH_SESSION_INTEGRATION_MONGO_URI
  || "mongodb://127.0.0.1:27018/?replicaSet=rs0";
const databaseName = `codeclash_http_logout_${process.pid}_${randomBytes(6).toString("hex")}`;
const origin = "http://127.0.0.1:5173";

async function connectSocket(url, cookie) {
  return new Promise((resolve, reject) => {
    const client = createSocketClient(url, {
      extraHeaders: { Origin: origin, Cookie: cookie },
      transports: ["websocket"],
      reconnection: false,
    });
    client.once("connect", () => resolve(client));
    client.once("connect_error", (error) => {
      client.close();
      reject(error);
    });
  });
}

test("HTTP logout revokes its real MongoDB session and disconnects its live Socket.IO client", async (t) => {
  assertIsolatedSessionMongoTarget(mongoUri);
  const [
    { createConfig },
    { createUnifiedServer },
    { default: User },
    { createSession, lookupSession },
    { createSessionCookieUtilities },
    { createCsrfUtilities },
  ] = await Promise.all([
    import("../src/config.js"),
    import("../src/appServer.js"),
    import("../src/models/User.js"),
    import("../src/security/sessionService.js"),
    import("../src/security/sessionCookies.js"),
    import("../src/security/csrf.js"),
  ]);
  const config = createConfig({
    ...process.env,
    NODE_ENV: "test",
    MONGO_URI: mongoUri,
    HTTP_SESSION_AUTH_ENABLED: "true",
    PRODUCT_ARENA_ENABLED: "false",
  });

  await mongoose.connect(mongoUri, { dbName: databaseName });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const user = await User.create({
    username: "http_logout_participant",
    email: `http-logout-${process.pid}@example.test`,
    password: "synthetic-password",
    role: "participant",
  });
  const session = await createSession(String(user._id));
  const sessionCookies = createSessionCookieUtilities(config);
  const csrfToken = createCsrfUtilities(config.jwtSecret).sign(session.session.sessionIdHash);
  const unified = createUnifiedServer({
    config,
    dependencies: {
      disconnectDatabase: async () => {},
      onExit: () => {},
      socketRevalidationIntervalMs: 1000,
    },
  });
  await new Promise((resolve) => unified.server.listen(0, "127.0.0.1", resolve));
  t.after(() => unified.shutDown("test"));

  const cookie = `${sessionCookies.name}=${encodeURIComponent(session.token)}`;
  const socket = await connectSocket(
    `http://127.0.0.1:${unified.server.address().port}`,
    cookie,
  );
  t.after(() => socket.close());

  const invalidated = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("HTTP logout did not invalidate the socket")), 2000);
    socket.once("session-invalid", (payload) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
  const response = await fetch(`http://127.0.0.1:${unified.server.address().port}/api/auth/logout`, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      Cookie: `${cookie}; codeclash_csrf=${encodeURIComponent(csrfToken)}`,
      "X-CSRF-Token": csrfToken,
      Connection: "close",
    },
    body: "{}",
  });

  assert.equal(response.status, 200);
  assert.equal((await response.json()).success, true);
  assert.equal(await lookupSession(session.token), null);
  assert.match((await invalidated).message, /logged out/i);
});

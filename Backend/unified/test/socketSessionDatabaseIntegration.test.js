import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { io as createSocketClient } from "../../../linking/CodeClash/node_modules/socket.io-client/build/esm/index.js";
import { createUnifiedServer } from "../src/appServer.js";
import Session from "../src/models/Session.js";
import User from "../src/models/User.js";
import Challenge from "../src/models/Challenge.js";
import Submission from "../src/models/Submission.js";
import { createSessionCookieUtilities } from "../src/security/sessionCookies.js";
import { createSessionJwtService } from "../src/security/jwt.js";
import { createSessionService } from "../src/security/sessionService.js";
import { hashSessionId } from "../src/security/sessionService.js";
import { socketSessionRegistry } from "../src/security/socketSessionRegistry.js";
import { assertIsolatedSessionMongoTarget } from "./sessionIntegrationTarget.js";

const mongoUri = process.env.CODECLASH_SESSION_INTEGRATION_MONGO_URI
  || "mongodb://127.0.0.1:27018/?replicaSet=rs0";
const databaseName = `codeclash_socket_sessions_${process.pid}_${randomBytes(6).toString("hex")}`;

function connectClient(url, { cookie, bearer, origin = "http://127.0.0.1:5173", transports = ["polling", "websocket"] } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (origin !== undefined) headers.Origin = origin;
    if (cookie !== undefined) headers.Cookie = cookie;
    const client = createSocketClient(url, {
      auth: bearer ? { token: bearer } : {},
      extraHeaders: headers,
      withCredentials: cookie !== undefined,
      transports,
      reconnection: false,
    });
    client.once("connect", () => resolve(client));
    client.once("connect_error", (error) => {
      client.close();
      reject(error);
    });
  });
}

async function startServer(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

test("real MongoDB sessions authenticate real Socket.IO polling and WebSocket connections", async (t) => {
  assertIsolatedSessionMongoTarget(mongoUri);
  await mongoose.connect(mongoUri, { dbName: databaseName });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  await Promise.all([User.syncIndexes(), Session.syncIndexes(), Challenge.syncIndexes()]);
  const password = "isolated-password";
  const host = await User.create({
    username: "socket_host",
    email: `socket-host-${process.pid}@example.test`,
    password,
    role: "host",
  });
  const participant = await User.create({
    username: "socket_participant",
    email: `socket-participant-${process.pid}@example.test`,
    password,
    role: "participant",
  });
  const otherHost = await User.create({
    username: "socket_other_host",
    email: `socket-other-host-${process.pid}@example.test`,
    password,
    role: "host",
  });
  const challenge = await Challenge.create({
    createdBy: host._id,
    title: "Real Socket Challenge",
    description: "Synthetic challenge",
    difficulty: "Beginner",
  });

  const secret = randomBytes(32).toString("base64url");
  const tokenService = createSessionJwtService(secret);
  const sessionService = createSessionService({
    sessionModel: Session,
    userModel: User,
    tokenService,
    ttlSeconds: 3600,
  });
  const sessionCookies = createSessionCookieUtilities({
    nodeEnv: "development",
    isProduction: false,
    sessionTtlSeconds: 3600,
    allowInsecureDevelopmentCookies: true,
  });
  const sessionA = await sessionService.createSession(String(participant._id));
  const sessionASecond = await sessionService.createSession(String(participant._id));
  const sessionHost = await sessionService.createSession(String(host._id));
  const sessionOther = await sessionService.createSession(String(otherHost._id));

  const unified = createUnifiedServer({
    config: {
      nodeEnv: "test",
      isProduction: false,
      httpSessionAuthEnabled: true,
      productArenaEnabled: false,
      corsOrigins: ["http://127.0.0.1:5173"],
      sessionTtlSeconds: 3600,
      allowInsecureDevelopmentCookies: false,
      jwtSecret: secret,
    },
    dependencies: {
      mountRoutes: false,
      lookupSession: sessionService.lookupSession,
      sessionCookies,
      // Keep periodic revalidation out of this explicit revocation-path test.
      // Otherwise it can invalidate socketA between the DB revocation and the
      // listener/manual registry disconnect below, making the assertion racy.
      socketRevalidationIntervalMs: 10000,
      UserModel: User,
      ChallengeModel: Challenge,
      SubmissionModel: Submission,
    },
  });
  const url = await startServer(unified.server);
  t.after(async () => {
    unified.io.disconnectSockets(true);
    await new Promise((resolve) => unified.io.close(() => resolve()));
  });

  const cookieA = `${sessionCookies.name}=${encodeURIComponent(sessionA.token)}`;
  let socketA;
  try {
    socketA = await connectClient(url, {
      cookie: cookieA,
      transports: ["polling"],
    });
  } catch (error) {
    throw new Error(`polling socketA failed: ${error.message}`);
  }
  t.after(() => socketA.close());
  socketA.emit("join-challenge", String(challenge._id));
  await new Promise((resolve) => setTimeout(resolve, 50));

  let socketASecond;
  const secondLookup = await sessionService.lookupSession(sessionASecond.token);
  assert.ok(secondLookup, "second session lookup must exist before socket connection");
  try {
    socketASecond = await connectClient(url, {
      cookie: `${sessionCookies.name}=${encodeURIComponent(sessionASecond.token)}`,
    });
  } catch (error) {
    throw new Error(`second independent session socket failed: ${error.message}`);
  }
  t.after(() => socketASecond.close());

  await assert.rejects(
    () => connectClient(url, { bearer: "legacy.jwt", origin: "http://127.0.0.1:5173" }),
    /Authentication required/,
  );
  await assert.rejects(
    () => connectClient(url, {
      cookie: `${sessionCookies.name}=malformed`,
      origin: "http://127.0.0.1:5173",
    }),
    /Authentication required/,
  );
  await assert.rejects(
    () => connectClient(url, {
      cookie: `${sessionCookies.name}=x; ${sessionCookies.name}=x`,
      origin: "http://127.0.0.1:5173",
    }),
    /Invalid session cookie/,
  );
  await assert.rejects(
    () => connectClient(url, {
      cookie: cookieA,
      origin: "http://example.test",
    }),
    /xhr poll error|Origin validation failed/,
  );

  let hostSocket;
  try {
    hostSocket = await connectClient(url, {
      cookie: `${sessionCookies.name}=${encodeURIComponent(sessionHost.token)}`,
    });
  } catch (error) {
    throw new Error(`host socket failed: ${error.message}`);
  }
  t.after(() => hostSocket.close());
  hostSocket.emit("join-challenge", String(challenge._id));
  await new Promise((resolve) => setTimeout(resolve, 50));

  let otherHostSocket;
  try {
    otherHostSocket = await connectClient(url, {
      cookie: `${sessionCookies.name}=${encodeURIComponent(sessionOther.token)}`,
    });
  } catch (error) {
    throw new Error(`other host socket failed: ${error.message}`);
  }
  t.after(() => otherHostSocket.close());
  const unauthorizedPromise = new Promise((resolve) => {
    otherHostSocket.once("error-message", resolve);
  });
  otherHostSocket.emit("join-challenge", String(challenge._id));
  assert.match((await unauthorizedPromise).message, /Not authorized/);

  const invalidated = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("socketA was not invalidated after revocation")), 1500);
    socketA.once("session-invalid", (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
  await sessionService.revokeSession(sessionA.token);
  assert.equal(await sessionService.lookupSession(sessionA.token), null);
  const claims = jwt.decode(sessionA.token);
  assert.equal(
    socketSessionRegistry.disconnectSession(hashSessionId(claims.jti), "Session revoked"),
    1,
  );
  await invalidated;
  await assert.rejects(
    () => connectClient(url, { cookie: cookieA }),
    /Authentication required/,
  );

  const unrelatedStillConnected = await connectClient(url, {
    cookie: `${sessionCookies.name}=${encodeURIComponent(sessionASecond.token)}`,
  });
  t.after(() => unrelatedStillConnected.close());
  unrelatedStillConnected.emit("join-challenge", String(challenge._id));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(unrelatedStillConnected.connected, true);
});

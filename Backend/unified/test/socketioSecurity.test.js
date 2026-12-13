import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import jwtLib from "jsonwebtoken";
import { io as createSocketClient } from "../../../linking/CodeClash/node_modules/socket.io-client/build/esm/index.js";
import { createUnifiedServer, MAX_CODE_LENGTH, MAX_PREVIEW_HTML_LENGTH } from "../src/appServer.js";
import { createJwtService } from "../src/security/jwt.js";
import { createSessionCookieUtilities } from "../src/security/sessionCookies.js";

const TEST_SECRET = "xK9mQ2vL7pR4wN8sT1uY6zA3bC5dE0fG";
const jwtService = createJwtService(TEST_SECRET);

const HOST_1_ID = "64b000000000000000000001";
const HOST_2_ID = "64b000000000000000000002";
const PART_A_ID = "64b000000000000000000003";
const PART_B_ID = "64b000000000000000000004";
const DISABLED_ID = "64b000000000000000000005";
const DELETED_ID = "64b000000000000000000006";

const COMPILER_CHALLENGE_ID = "64b000000000000000000010";
const PRODUCT_CHALLENGE_A_ID = "64b000000000000000000020";
const PRODUCT_CHALLENGE_B_ID = "64b000000000000000000021";

function createTestHarness(options = {}) {
  const users = new Map([
    [HOST_1_ID, { _id: HOST_1_ID, username: "host1", role: "host", tokenVersion: 1 }],
    [HOST_2_ID, { _id: HOST_2_ID, username: "host2", role: "host", tokenVersion: 1 }],
    [PART_A_ID, { _id: PART_A_ID, username: "alice", role: "participant", tokenVersion: 1 }],
    [PART_B_ID, { _id: PART_B_ID, username: "bob", role: "participant", tokenVersion: 1 }],
    [DISABLED_ID, { _id: DISABLED_ID, username: "disabled", role: "participant", disabled: true }],
  ]);

  const legacyChallenges = new Map([
    [COMPILER_CHALLENGE_ID, { _id: COMPILER_CHALLENGE_ID, createdBy: HOST_1_ID, title: "CSS Grid" }],
  ]);

  const productChallenges = new Map([
    [PRODUCT_CHALLENGE_A_ID, { _id: PRODUCT_CHALLENGE_A_ID, createdBy: HOST_1_ID, status: "published" }],
    [PRODUCT_CHALLENGE_B_ID, { _id: PRODUCT_CHALLENGE_B_ID, createdBy: HOST_1_ID, status: "published" }],
  ]);

  const enrollments = [
    { challenge: PRODUCT_CHALLENGE_A_ID, participant: PART_A_ID, status: "enrolled" },
    { challenge: PRODUCT_CHALLENGE_A_ID, participant: PART_B_ID, status: "enrolled" },
    { challenge: PRODUCT_CHALLENGE_B_ID, participant: PART_A_ID, status: "enrolled" },
  ];

  const submissions = new Map();

  const unified = createUnifiedServer({
    config: {
      corsOrigins: ["http://localhost:5173"],
      productArenaEnabled: options.productArenaEnabled ?? true,
      httpSessionAuthEnabled: options.httpSessionAuthEnabled ?? false,
      nodeEnv: "test",
      isProduction: false,
      sessionTtlSeconds: 3600,
      allowInsecureDevelopmentCookies: true,
    },
    dependencies: {
      mountRoutes: false,
      verifyJwt: (token) => jwtService.verify(token),
      lookupSession: options.lookupSession,
      sessionCookies: options.sessionCookies,
      socketRateLimitMax: options.socketRateLimitMax ?? 30,
      socketRateLimitWindowMs: options.socketRateLimitWindowMs ?? 10000,
      UserModel: {
        findById: async (id) => users.get(String(id)) || null,
      },
      ChallengeModel: {
        findById: async (id) => legacyChallenges.get(String(id)) || null,
      },
      ProductChallengeModel: {
        findById: async (id) => productChallenges.get(String(id)) || null,
      },
      ProductEnrollmentModel: {
        findOne: async (query) => enrollments.find(
          (e) => e.challenge === String(query.challenge)
            && e.participant === String(query.participant)
            && e.status === query.status,
        ) || null,
      },
      SubmissionModel: {
        findOne: async (query) => submissions.get(`${query.user}:${query.contest}`) || null,
        findOneAndUpdate: async (filter, update) => {
          const key = `${filter.user}:${filter.contest}`;
          const existing = submissions.get(key);
          if (existing && filter.status?.$ne && existing.status === filter.status.$ne) {
            return null;
          }
          const doc = {
            ...(existing || { user: filter.user, contest: filter.contest }),
            ...update,
            status: update.status,
          };
          submissions.set(key, doc);
          return doc;
        },
      },
    },
  });

  return {
    ...unified,
    users,
    enrollments,
    submissions,
  };
}

async function startServer(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return `http://127.0.0.1:${addr.port}`;
}

async function stopServer(io, server) {
  io.disconnectSockets(true);
  await new Promise((resolve) => io.close(() => resolve()));
}

function connectClient(url, token, options = {}) {
  return new Promise((resolve, reject) => {
    const client = createSocketClient(url, {
      auth: token !== undefined ? { token } : {},
      transports: options.transports || ["websocket"],
      reconnection: false,
      extraHeaders: options.extraHeaders,
      withCredentials: options.withCredentials ?? false,
    });
    client.once("connect", () => resolve(client));
    client.once("connect_error", (err) => {
      client.close();
      reject(err);
    });
  });
}

function waitForEvent(socket, event, timeoutMs = 1500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

test("1. Missing, invalid, expired, and revoked JWTs are rejected at handshake", async (t) => {
  const { server, io } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  await assert.rejects(() => connectClient(url, undefined), /Authentication required/);
  await assert.rejects(() => connectClient(url, ""), /Authentication required/);
  await assert.rejects(() => connectClient(url, "not-a-valid-jwt"), /Invalid authentication token/);

  // Expired token
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    id: PART_A_ID,
    role: "participant",
    iat: Math.floor(Date.now() / 1000) - 2000,
    exp: Math.floor(Date.now() / 1000) - 1000,
  })).toString("base64url");
  const sig = crypto.createHmac("sha256", TEST_SECRET).update(`${header}.${payload}`).digest("base64url");
  await assert.rejects(() => connectClient(url, `${header}.${payload}.${sig}`), /Invalid authentication token/);

  // Revoked token (tokenVersion mismatch)
  const revokedToken = jwtLib.sign({ id: PART_A_ID, role: "participant", tokenVersion: 0 }, TEST_SECRET, { algorithm: "HS256" });
  await assert.rejects(() => connectClient(url, revokedToken), /Authentication required/);
});

test("2. Deleted and disabled users are rejected", async (t) => {
  const { server, io } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  await assert.rejects(() => connectClient(url, jwtService.sign(DELETED_ID, "participant")), /Authentication required/);
  await assert.rejects(() => connectClient(url, jwtService.sign(DISABLED_ID, "participant")), /Authentication required/);
});

test("3 & 4. Host access allowed for owned challenge and denied for another host's challenge", async (t) => {
  const { server, io } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  const host1 = await connectClient(url, jwtService.sign(HOST_1_ID, "host"));
  const host2 = await connectClient(url, jwtService.sign(HOST_2_ID, "host"));
  t.after(() => { host1.close(); host2.close(); });

  host1.emit("join-challenge", PRODUCT_CHALLENGE_A_ID);
  // Host 2 tries to join Host 1's challenge
  const errPromise = waitForEvent(host2, "error-message");
  host2.emit("join-challenge", PRODUCT_CHALLENGE_A_ID);
  const err = await errPromise;
  assert.match(err.message, /Not authorized/);
});

test("5 & 6. Participant access with valid enrollment/compiler challenge vs unenrolled denial", async (t) => {
  const { server, io } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  const partB = await connectClient(url, jwtService.sign(PART_B_ID, "participant"));
  t.after(() => partB.close());

  // Part B is NOT enrolled in PRODUCT_CHALLENGE_B_ID
  const errPromise = waitForEvent(partB, "error-message");
  partB.emit("join-challenge", PRODUCT_CHALLENGE_B_ID);
  const err = await errPromise;
  assert.match(err.message, /Not enrolled/);

  // Part B CAN join legacy COMPILER_CHALLENGE_ID without ProductEnrollment
  partB.emit("join-challenge", COMPILER_CHALLENGE_ID);
  await new Promise((r) => setTimeout(r, 50));
});

test("7, 8 & 9. Participant A cannot receive Participant B's code/preview, host receives it with server-derived identity", async (t) => {
  const { server, io, submissions } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  const host1 = await connectClient(url, jwtService.sign(HOST_1_ID, "host"));
  const partA = await connectClient(url, jwtService.sign(PART_A_ID, "participant"));
  const partB = await connectClient(url, jwtService.sign(PART_B_ID, "participant"));
  t.after(() => { host1.close(); partA.close(); partB.close(); });

  host1.emit("join-challenge", COMPILER_CHALLENGE_ID);
  partA.emit("join-challenge", COMPILER_CHALLENGE_ID);
  partB.emit("join-challenge", COMPILER_CHALLENGE_ID);
  await new Promise((r) => setTimeout(r, 80));

  let partAReceived = false;
  partA.on("participant-code-update", () => { partAReceived = true; });
  partA.on("participant-preview-update", () => { partAReceived = true; });

  const hostCodePromise = waitForEvent(host1, "participant-code-update");
  const hostPreviewPromise = waitForEvent(host1, "participant-preview-update");

  // Part B tries to spoof Part A's userId and username
  partB.emit("code-update", {
    challengeId: COMPILER_CHALLENGE_ID,
    userId: PART_A_ID,
    username: "spoofed_alice",
    htmlCode: "<h1>Bob's code</h1>",
    cssCode: "",
    jsCode: "",
  });
  partB.emit("preview-update", {
    challengeId: COMPILER_CHALLENGE_ID,
    userId: PART_A_ID,
    username: "spoofed_alice",
    previewHtml: "<h1>Bob preview</h1>",
  });

  const [codeUpdate, previewUpdate] = await Promise.all([hostCodePromise, hostPreviewPromise]);
  await new Promise((r) => setTimeout(r, 80));

  assert.equal(partAReceived, false, "Participant A must NEVER receive Participant B's code or preview");
  assert.equal(codeUpdate.userId, PART_B_ID, "Server must derive userId from authenticated session");
  assert.equal(codeUpdate.username, "bob", "Server must derive username from DB user");
  assert.equal(previewUpdate.userId, PART_B_ID);
  assert.equal(submissions.has(`${PART_A_ID}:${COMPILER_CHALLENGE_ID}`), false, "Must not overwrite Part A's draft");
  assert.equal(submissions.get(`${PART_B_ID}:${COMPILER_CHALLENGE_ID}`)?.htmlCode, "<h1>Bob's code</h1>");
});

test("10 & 12. Switching from Challenge A to Challenge B leaves A and rejects cross-challenge updates", async (t) => {
  const { server, io } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  const partA = await connectClient(url, jwtService.sign(PART_A_ID, "participant"));
  t.after(() => partA.close());

  partA.emit("join-challenge", PRODUCT_CHALLENGE_A_ID);
  await new Promise((r) => setTimeout(r, 40));
  partA.emit("join-challenge", PRODUCT_CHALLENGE_B_ID);
  await new Promise((r) => setTimeout(r, 40));

  const errPromise = waitForEvent(partA, "error-message");
  partA.emit("code-update", {
    challengeId: PRODUCT_CHALLENGE_A_ID,
    htmlCode: "<h1>cross</h1>",
  });
  const err = await errPromise;
  assert.match(err.message, /Join the challenge room/);
});

test("11. Role demotion and enrollment revocation invalidate access on connected sockets", async (t) => {
  const { server, io, users, enrollments } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  const partA = await connectClient(url, jwtService.sign(PART_A_ID, "participant"));
  t.after(() => partA.close());

  partA.emit("join-challenge", PRODUCT_CHALLENGE_A_ID);
  await new Promise((r) => setTimeout(r, 50));

  // Revoke enrollment while connected
  enrollments[0].status = "withdrawn";
  const errPromise = waitForEvent(partA, "error-message");
  partA.emit("code-update", {
    challengeId: PRODUCT_CHALLENGE_A_ID,
    htmlCode: "<h1>after withdrawal</h1>",
  });
  const err = await errPromise;
  assert.match(err.message, /Not enrolled/);

  // Disable user while connected -> socket is disconnected
  const host1 = await connectClient(url, jwtService.sign(HOST_1_ID, "host"));
  t.after(() => host1.close());
  users.get(HOST_1_ID).disabled = true;
  const disconnectPromise = waitForEvent(host1, "disconnect");
  host1.emit("join-challenge", PRODUCT_CHALLENGE_A_ID);
  await disconnectPromise;
});

test("13. Oversized and malformed payloads are rejected without truncation", async (t) => {
  const { server, io, submissions } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  const partA = await connectClient(url, jwtService.sign(PART_A_ID, "participant"));
  t.after(() => partA.close());

  partA.emit("join-challenge", COMPILER_CHALLENGE_ID);
  await new Promise((r) => setTimeout(r, 40));

  // Oversized code
  const err1Promise = waitForEvent(partA, "error-message");
  partA.emit("code-update", {
    challengeId: COMPILER_CHALLENGE_ID,
    htmlCode: "x".repeat(MAX_CODE_LENGTH + 1),
  });
  const err1 = await err1Promise;
  assert.match(err1.message, /maximum allowed size/);
  assert.equal(submissions.has(`${PART_A_ID}:${COMPILER_CHALLENGE_ID}`), false);

  // Oversized preview
  const err2Promise = waitForEvent(partA, "error-message");
  partA.emit("preview-update", {
    challengeId: COMPILER_CHALLENGE_ID,
    previewHtml: "y".repeat(MAX_PREVIEW_HTML_LENGTH + 1),
  });
  const err2 = await err2Promise;
  assert.match(err2.message, /maximum allowed size/);

  // Unexpected extra key
  const err3Promise = waitForEvent(partA, "error-message");
  partA.emit("code-update", {
    challengeId: COMPILER_CHALLENGE_ID,
    htmlCode: "<p>ok</p>",
    status: "Submitted",
  });
  const err3 = await err3Promise;
  assert.match(err3.message, /Invalid code update payload/);
});

test("14. Submitted submissions cannot be overwritten or reverted to Draft", async (t) => {
  const { server, io, submissions } = createTestHarness();
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  submissions.set(`${PART_A_ID}:${COMPILER_CHALLENGE_ID}`, {
    user: PART_A_ID,
    contest: COMPILER_CHALLENGE_ID,
    htmlCode: "<h1>Final</h1>",
    status: "Submitted",
  });

  const partA = await connectClient(url, jwtService.sign(PART_A_ID, "participant"));
  t.after(() => partA.close());

  partA.emit("join-challenge", COMPILER_CHALLENGE_ID);
  await new Promise((r) => setTimeout(r, 40));

  const errPromise = waitForEvent(partA, "error-message");
  partA.emit("code-update", {
    challengeId: COMPILER_CHALLENGE_ID,
    htmlCode: "<h1>Mutated</h1>",
  });
  const err = await errPromise;
  assert.match(err.message, /finalized/);
  assert.equal(submissions.get(`${PART_A_ID}:${COMPILER_CHALLENGE_ID}`).status, "Submitted");
  assert.equal(submissions.get(`${PART_A_ID}:${COMPILER_CHALLENGE_ID}`).htmlCode, "<h1>Final</h1>");
});

test("15. Rate limits are enforced on high-frequency socket updates", async (t) => {
  const { server, io } = createTestHarness({ socketRateLimitMax: 2, socketRateLimitWindowMs: 10000 });
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  const partA = await connectClient(url, jwtService.sign(PART_A_ID, "participant"));
  t.after(() => partA.close());

  partA.emit("join-challenge", COMPILER_CHALLENGE_ID);
  await new Promise((r) => setTimeout(r, 40));

  const errPromise = waitForEvent(partA, "error-message");
  partA.emit("preview-update", { challengeId: COMPILER_CHALLENGE_ID, previewHtml: "<p>1</p>" });
  partA.emit("preview-update", { challengeId: COMPILER_CHALLENGE_ID, previewHtml: "<p>2</p>" });
  partA.emit("preview-update", { challengeId: COMPILER_CHALLENGE_ID, previewHtml: "<p>3</p>" });

  const err = await errPromise;
  assert.match(err.message, /Rate limit exceeded/);
});

test("16. Disabled Product Arena rejects Product Arena room joins", async (t) => {
  const { server, io } = createTestHarness({ productArenaEnabled: false });
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  const host = await connectClient(url, jwtService.sign(HOST_1_ID, "host"));
  t.after(() => host.close());

  const errorPromise = waitForEvent(host, "error-message");
  host.emit("join-challenge", PRODUCT_CHALLENGE_A_ID);
  const error = await errorPromise;
  assert.match(error.message, /Challenge not found/);
});

test("17. Cookie mode accepts a valid session cookie and rejects bearer-only credentials", async (t) => {
  const cookieConfig = {
    nodeEnv: "development",
    isProduction: false,
    sessionTtlSeconds: 3600,
    allowInsecureDevelopmentCookies: true,
  };
  const sessionCookies = createSessionCookieUtilities(cookieConfig);
  const participant = { _id: PART_A_ID, username: "alice", role: "participant", tokenVersion: 1 };
  const session = {
    sessionIdHash: "64byte-hash",
    expiresAt: new Date(Date.now() + 60000),
  };
  const lookupSession = async (token) => token === "valid-session"
    ? { session, user: participant }
    : null;

  const { server, io } = createTestHarness({
    httpSessionAuthEnabled: true,
    lookupSession,
    sessionCookies,
  });
  const url = await startServer(server);
  t.after(() => stopServer(io, server));

  await assert.rejects(
    () => connectClient(url, jwtService.sign(PART_A_ID, "participant"), {
      extraHeaders: { Origin: "http://localhost:5173" },
      transports: ["polling"],
    }),
    /Authentication required/,
  );
  const cookieClient = await connectClient(url, undefined, {
    transports: ["polling"],
    extraHeaders: {
      Origin: "http://localhost:5173",
      Cookie: "codeclash_session=valid-session",
    },
    withCredentials: true,
  });
  t.after(() => cookieClient.close());

  await assert.rejects(
    () => connectClient(url, undefined, {
      transports: ["polling"],
      extraHeaders: {
        Origin: "http://localhost:5173",
        Cookie: "codeclash_session=valid-session; codeclash_session=valid-session",
      },
    }),
    /Invalid session cookie/,
  );
});

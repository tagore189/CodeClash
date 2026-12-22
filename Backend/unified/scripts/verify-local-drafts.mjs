// Run against a disposable local replica set only. No external endpoints or tokens.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import mongoose from "mongoose";
import { createRequire } from "node:module";
import User from "../src/models/User.js";
import Challenge from "../src/models/Challenge.js";
import Submission from "../src/models/Submission.js";

const { io } = createRequire(new URL("../../../linking/CodeClash/package.json", import.meta.url))("socket.io-client");
const dbName = "codeclash_test_drafts_" + randomBytes(8).toString("hex");
const uri = "mongodb://127.0.0.1:27018/" + dbName + "?replicaSet=rs0";
const origin = "http://127.0.0.1:5173";
Object.assign(process.env, {
  NODE_ENV: "test", MONGO_URI: uri, JWT_SECRET: randomBytes(48).toString("base64url"),
  CORS_ORIGINS: origin, PRODUCT_ARENA_ENABLED: "false", HTTP_SESSION_AUTH_ENABLED: "false",
});
const { signToken } = await import("../src/security/jwt.js");
const { getConfig } = await import("../src/config.js");
const { createUnifiedServer } = await import("../src/appServer.js");
await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
const app = createUnifiedServer({ config: getConfig() });
const clients = [];
try {
  await Submission.init();
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const target = "http://127.0.0.1:" + app.server.address().port;
  const [host, ...participants] = await User.create(Array.from({ length: 11 }, (_, i) => ({
    username: "synthetic" + i, email: i + "@example.test", password: randomBytes(24).toString("hex"),
    role: i ? "participant" : "host",
  })));
  const contestId = String((await Challenge.create({ title: "Draft recovery", createdBy: host._id }))._id);
  const token = user => signToken(String(user._id), user.role, 0);
  async function request(user, path, body) {
    const res = await fetch(target + "/api/submissions" + path, {
      method: body ? "POST" : "GET",
      headers: { Origin: origin, Authorization: "Bearer " + token(user), "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
    });
    const result = await res.json();
    assert.ok(res.ok, res.status + " " + result.message);
    return result.data;
  }
  await Promise.all(participants.map(async (user, i) => {
    const socket = io(target, { transports: ["websocket"], extraHeaders: { Origin: origin },
      auth: { token: token(user) }, reconnection: false, autoConnect: false });
    clients.push(socket);
    async function join() {
      const connected = once(socket, "connect", { signal: AbortSignal.timeout(5000) });
      socket.connect();
      await connected;
      socket.emit("join-challenge", contestId);
      await delay(200);
    }
    const sourceFiles = [{ filename: "index.html", content: "" }, { filename: "extra.js", content: String(i) }];
    await join();
    for (let round = 0; round < 2; round++) {
      if (round) {
        socket.disconnect();
        await join();
        sourceFiles[1].content += "-reconnected";
      }
      const ack = await socket.timeout(5000).emitWithAck("code-update", { challengeId: contestId, sourceFiles });
      assert.equal(ack.saved, true);
      assert.deepEqual((await request(user, "/draft/" + contestId)).sourceFiles, sourceFiles);
    }
    const legacyRejected = once(socket, "error-message", { signal: AbortSignal.timeout(5000) });
    socket.emit("code-update", { challengeId: contestId, htmlCode: "stale tab" });
    await legacyRejected;
    assert.deepEqual((await request(user, "/draft/" + contestId)).sourceFiles, sourceFiles);
    const row = await request(user, "", { contestId, sourceFiles });
    const rejected = once(socket, "error-message", { signal: AbortSignal.timeout(5000) });
    socket.emit("code-update", { challengeId: contestId, htmlCode: "late" });
    assert.match((await rejected)[0].message, /finalized/);
    assert.deepEqual(await request(host, "/" + row._id + "/files"), sourceFiles);
    assert.equal((await request(host, "/" + row._id + "/grade", { score: i })).score, i);
  }));
  assert.equal(await Submission.countDocuments({ status: "Submitted", evaluated: true }), 10);
  console.log("10 participants passed WebSocket save, reconnect, recovery, finalization, late-write rejection and grading.");
} finally {
  for (const socket of clients) socket.close();
  await new Promise(resolve => app.io.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

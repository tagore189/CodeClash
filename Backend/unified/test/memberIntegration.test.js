import Profile from "../src/models/Profile.js";
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import express from "express";
import { randomBytes } from "node:crypto";
import User from "../src/models/User.js";
import Session from "../src/models/Session.js";
import Challenge from "../src/models/Challenge.js";
import Submission from "../src/models/Submission.js";
process.env.NODE_ENV = "test";
process.env.HTTP_SESSION_AUTH_ENABLED = "false";
process.env.JWT_SECRET = randomBytes(40).toString("hex");
const { signToken } = await import("../src/security/jwt.js");
const { adminRouter, purgeDueAccounts } = await import("../src/routes/admin.js");
const app = express();
app.use(express.json());
for (const name of ["challenges", "progress", "arena", "submissions"])
  app.use("/" + name, (await import("../src/routes/" + name + ".js")).default);
let proof;
app.use(
  "/admin",
  (req, res, next) => {
    req.authSession = proof;
    next();
  },
  adminRouter({ sockets: { sockets: new Map() } }),
);
test("participant progress, mystery access, battle isolation, deletion and recovery", async (t) => {
  await mongoose.connect("mongodb://127.0.0.1:27018/?replicaSet=rs0", {
    dbName: "codeclash_member_" + randomBytes(8).toString("hex"),
    serverSelectionTimeoutMS: 5000,
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const [h, a, b, c] = await User.create(
    ["host", "participant", "participant", "host"].map((role, i) => ({
      role,
      googleId: "g" + i,
      email: i + "@example.org",
    })),
  );
  process.env.SUPER_ADMIN_USER_ID = String(h._id);
  async function request(user, path, body, status = 200) {
    const res = await fetch("http://127.0.0.1:" + server.address().port + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + signToken(String(user._id), user.role, 0),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await res.text();
    assert.equal(res.status, status, path + " " + data.slice(0, 120));
    return data.startsWith("{") ? JSON.parse(data) : {};
  }
  const task = {
    title: "Mystery",
    description: "secret",
    revealAt: new Date(Date.now() + 60000),
    end: new Date(Date.now() + 120000),
  };
  const { data: item } = await request(h, "/challenges", task, 201);
  assert.equal((await request(a, "/challenges")).data[0].description, undefined);
  assert.equal((await request(h, "/challenges/mine")).data[0].description, "secret");
  await request(a, "/submissions", { contestId: item._id, htmlCode: "x", level: "Beginner" }, 403);
  await Challenge.updateOne({ _id: item._id }, { revealAt: new Date(0) });
  assert.equal((await request(a, "/challenges")).data[0].description, "secret");
  await request(a, "/progress/saved/" + item._id, { saved: true });
  assert.deepEqual((await request(a, "/progress/saved")).ids, [item._id]);
  assert.deepEqual((await request(b, "/progress/saved")).ids, []);
  const [row] = await Submission.create(
    [a, b].map((u, i) => ({
      user: u._id,
      username: "example",
      contest: item._id,
      status: "Submitted",
      score: 80 + i,
      evaluated: true,
      htmlCode: "private",
      submittedAt: new Date(),
    })),
  );
  assert.equal((await request(a, "/progress")).rows[0].rank, 2);
  assert.equal((await request(a, "/progress/source/" + row.id)).files[0].content, "private");
  await request(b, "/progress/source/" + row.id, undefined, 404);
  await request(h, "/arena/brief", { title: "Puzzle", task: "hidden", minutes: 5, difficulty: "Beginner" });
  const brief = (await request(a, "/arena")).briefs[0]._id;
  const room = async (u) => (await request(u, "/arena")).rooms[0];
  const visitor = await User.create({ role: "participant", username: "Visitor", googleId: "visit" });
  const duel = { mode: "duel", difficulty: "Beginner", minutes: 10 };
  await request(h, "/arena/play", duel, 403);
  await request(a, "/arena/play", { ...duel, minutes: 4 }, 409);
  await request(a, "/arena/play", duel);
  const open = await room(a);
  assert.match(open.code, /^[A-Z2-9]{6}$/);
  assert.equal(open.rules, undefined);
  assert.equal(open.taskKey, undefined);
  await request(a, "/arena/play", { mode: "join", code: open.code }, 409);
  await request(b, "/arena/play", { mode: "join", code: open.code.toLowerCase() });
  await request(visitor, "/arena/play", { mode: "join", code: open.code }, 409);
  const duelPath = "/arena/" + open.id + "/";
  const Rooms = mongoose.model("BattleRoom");
  await request(a, duelPath + "ready", {});
  assert.equal((await room(b)).players[0].ready, true);
  await request(b, duelPath + "ready", {});
  assert.equal((await room(a)).rules, undefined);
  await request(a, duelPath + "submit", { source: "early" }, 409);
  await Rooms.updateOne({ _id: open.id }, { start: new Date(0), taskKey: "profile" });
  const live = await room(a);
  assert.equal(live.rules.length, 5);
  assert.deepEqual(live.rules, (await room(b)).rules);
  await request(a, duelPath + "submit", { source: "<article><p>Bio</p></article>", scores: [100, 0] });
  assert.equal((await room(b)).checks, undefined);
  await request(a, duelPath + "submit", { source: "duplicate" }, 409);
  await request(b, duelPath + "submit", { source: "<article></article>" });
  const finished = await room(b);
  assert.equal(finished.state, "Complete");
  assert.deepEqual(finished.scores, [40, 20]);
  assert.equal(finished.changes.length, 0);
  assert.equal(JSON.stringify(finished).includes("Bio"), false);
  await request(h, duelPath + "grade", { scores: [0, 100] }, 409);
  await Promise.all([a, b].map((u) => request(u, "/arena/play", { mode: "rematch", previous: open.id })));
  const again = await room(a);
  assert.equal(again.id, (await room(b)).id);
  assert.equal(again.state, "Ready");
  assert.notEqual((await Rooms.findById(again.id)).taskKey, "profile");
  await Rooms.updateOne({ _id: again.id }, { start: new Date(0), end: new Date(1) });
  const tied = await room(a);
  assert.equal(tied.state, "Complete");
  assert.deepEqual(tied.scores, [0, 0]);
  await request(a, "/arena/" + again.id + "/submit", { source: "late" }, 409);
  await request(a, "/arena/play", { brief, mode: "private" });
  const { code, id } = await room(a);
  await request(b, "/arena/play", { code, mode: "join" });
  assert.equal((await room(b)).task, undefined);
  await request(a, "/arena/" + id + "/leave", {});
  await Promise.all([a, b].map((u) => request(u, "/arena/play", { brief, mode: "ranked" })));
  const match = (await room(a)).id;
  assert.equal(match, (await room(b)).id);
  const path = "/arena/" + match + "/";
  await Promise.all([a, b].map((u) => request(u, path + "ready", {})));
  assert.equal((await room(a)).task, undefined);
  await request(a, path + "submit", { source: "early" }, 409);
  await mongoose.model("BattleRoom").updateOne({ _id: match }, { start: new Date(0) });
  assert.equal((await room(a)).task, "hidden");
  await request(a, path + "submit", { source: "private" });
  await request(a, path + "submit", { source: "duplicate" }, 409);
  await request(b, path + "submit", { source: "other" });
  assert.equal((await room(b)).sources, undefined);
  await request(c, path + "review", undefined, 409);
  await request(a, path + "review", undefined, 403);
  assert.equal((await request(h, path + "review")).sources.length, 2);
  await request(c, path + "grade", { scores: [100, 10] }, 409);
  await request(h, path + "grade", { scores: [100, 10] });
  await request(h, path + "grade", { scores: [100, 10] }, 409);
  assert.equal(Math.abs((await request(a, "/arena")).rating - 1000), 16);
  await Profile.create({ username: "test", userId: a._id });
  const admin = "/admin/users/" + a.id + "/";
  await request(h, admin + "delete", { email: a.email }, 409);
  proof = await Session.create({
    user: h._id,
    sessionIdHash: randomBytes(32).toString("hex"),
    expiresAt: new Date(Date.now() + 60000),
    deleteTarget: a.id,
    deleteUntil: new Date(Date.now() + 60000),
  });
  await request(h, admin + "delete", { email: b.email }, 409);
  await request(h, admin + "delete", { email: a.email });
  await request(a, "/progress", undefined, 401);
  assert.equal((await Profile.findOne({ userId: a._id })).privateAccount, true);
  await purgeDueAccounts();
  await request(h, admin + "recover", {});
  assert.equal((await User.findById(a.id)).status, "active");
  assert.equal((await Profile.findOne({ userId: a._id })).privateAccount, false);
  await request(h, admin + "delete", { email: a.email }, 409);
  await User.updateOne({ _id: a.id }, { status: "disabled", purgeAt: new Date(0) });
  await purgeDueAccounts();
  assert.equal(await User.findById(a.id), null);
  assert.equal(await Profile.findOne({ userId: a._id }), null);
  assert.equal((await Submission.findById(row.id)).username, "Deleted participant");
});

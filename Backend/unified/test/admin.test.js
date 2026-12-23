import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import express from "express";
import { randomBytes } from "node:crypto";
import User from "../src/models/User.js";
import Session from "../src/models/Session.js";

process.env.NODE_ENV = "test";
process.env.HTTP_SESSION_AUTH_ENABLED = "false";
process.env.JWT_SECRET = randomBytes(40).toString("base64url");
const { adminRouter } = await import("../src/routes/admin.js");
const { signToken } = await import("../src/security/jwt.js");

test("admin privileges are isolated, approvals audited, and revocations invalidate access", async t => {
  const owner = String(new mongoose.Types.ObjectId());
  const host = String(new mongoose.Types.ObjectId());
  const member = String(new mongoose.Types.ObjectId());
  process.env.SUPER_ADMIN_USER_ID = owner;
  const app = express();
  const disconnected = [];
  const sockets = new Map([["one", { data: { userId: member }, disconnect: () => disconnected.push(member) }]]);
  app.use("/api/admin", adminRouter({ sockets: { sockets } }));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => server.close());
  t.mock.method(User, "findById", async id => ({
    _id: id, googleId: "fixture", role: id === member ? "participant" : "host", tokenVersion: 0,
  }));
  const request = (id, path, method = "POST") => fetch("http://127.0.0.1:" + server.address().port + "/api/admin/" + path, {
    method, headers: id ? { Authorization: "Bearer " + signToken(id, "host", 0) } : {},
  });
  assert.equal((await request(null, "users", "GET")).status, 401);
  for (const id of [host, member]) {
    assert.equal((await request(id, "users", "GET")).status, 403);
    assert.equal((await request(id, "users/" + member + "/grant")).status, 403);
  }
  assert.equal((await request(owner, "users/" + owner + "/suspend")).status, 403);
  assert.equal((await request(owner, "users/" + member + "/superadmin")).status, 400);
  const apply = t.mock.method(User, "updateOne", async () => ({ modifiedCount: 1 }));
  assert.equal((await request(member, "request-host")).status, 201);
  assert.equal(apply.mock.calls[0].arguments[0]._id, member);
  assert.deepEqual(Object.keys(apply.mock.calls[0].arguments[1].$set), ["hostRequestedAt"]);
  const session = {};
  t.mock.method(mongoose.connection, "transaction", async run => run(session));
  const update = t.mock.method(User, "findOneAndUpdate", async () => ({ email: "fixture@example.test" }));
  const audit = t.mock.method(mongoose.model("AdminActivity"), "create", async () => []);
  const revoke = t.mock.method(Session, "updateMany", async () => ({}));
  for (const action of ["approve", "revoke", "grant", "suspend", "restore", "decline"]) {
    assert.equal((await request(owner, "users/" + member + "/" + action)).status, 200);
    assert.equal(audit.mock.calls.at(-1).arguments[0][0].action, action);
    assert.equal(audit.mock.calls.at(-1).arguments[1].session, session);
  }
  assert.deepEqual(update.mock.calls[0].arguments[0].hostRequestedAt, { $ne: null });
  assert.equal(update.mock.calls[0].arguments[1].$set.role, "host");
  assert.equal(update.mock.calls[1].arguments[1].$inc.tokenVersion, 1);
  assert.equal(revoke.mock.callCount(), 2);
  assert.deepEqual(disconnected, [member, member]);
  update.mock.mockImplementationOnce(async () => null);
  assert.equal((await request(owner, "users/" + member + "/approve")).status, 409);
  assert.equal(audit.mock.callCount(), 6);
  delete process.env.SUPER_ADMIN_USER_ID;
  assert.equal((await request(owner, "users", "GET")).status, 403);
});

import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import User from "../src/models/User.js";
import Session from "../src/models/Session.js";
import { issueLink, installAccountMail } from "../src/security/accountMail.js";

test("Resend reset stores a digest, enforces expiry, revokes sessions and consumes once", async t => {
  Object.assign(process.env, { NODE_ENV: "test", JWT_SECRET: randomBytes(32).toString("base64url"),
    CORS_ORIGINS: "http://localhost:5173", EMAIL_FROM: "sender@example.test", RESEND_API_KEY: "fixture" });
  const account = { _id: "fixture", email: "test@example.test", authProvider: "local", password: "old", tokenVersion: 0 };
  const messages = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    messages.push(JSON.parse(options.body));
    return { ok: true };
  });
  t.mock.method(User, "updateOne", async (_, changes) => {
    Object.assign(account, changes.$set);
    return { modifiedCount: 1 };
  });
  await issueLink(account);
  const token = messages[0].text.split("#")[1].split("\n")[0];
  assert.equal(account.recoveryHash, createHash("sha256").update(token).digest("hex"));
  assert.ok(account.recoveryExpires > new Date());
  const handlers = {};
  installAccountMail({ get() {}, post(path, csrf, handler) { handlers[path] = handler; } }, () => {});
  t.mock.method(User, "exists", async filter => filter.recoveryHash === account.recoveryHash);
  t.mock.method(User, "findOneAndUpdate", async (filter, update) => {
    assert.ok(filter.recoveryExpires.$gt instanceof Date);
    assert.equal(update.$inc.tokenVersion, 1);
    assert.deepEqual(update.$unset, { recoveryHash: 1, recoveryExpires: 1 });
    delete account.recoveryHash;
    return { ...account, ...update.$set };
  });
  t.mock.method(Session, "find", () => ({ select: async () => [] }));
  const revoke = t.mock.method(Session, "updateMany", async () => ({}));
  const res = { code: 200, status(code) { this.code = code; return this; }, json() {} };
  const req = { body: { token, password: "sample password for testing" } };
  await handlers["/complete-link"](req, res);
  assert.equal(res.code, 200);
  assert.equal(revoke.mock.callCount(), 1);
  await handlers["/complete-link"](req, res);
  assert.equal(res.code, 400);
  assert.equal(revoke.mock.callCount(), 1);
  await issueLink({ ...account, authProvider: "google" });
  assert.equal(messages.length, 2);
});

// Loopback-only browser rehearsal. Persistence and the initial Google identity are fixtures.
import express from "express";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { chromium } from "../../../linking/CodeClash/node_modules/playwright/index.mjs";
import User from "../src/models/User.js";
import Session from "../src/models/Session.js";

const app = express();
const server = await new Promise(resolve => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const origin = "http://localhost:" + server.address().port;
const id = String(new mongoose.Types.ObjectId());
Object.assign(process.env, { NODE_ENV: "test", HTTP_SESSION_AUTH_ENABLED: "true", JWT_SECRET: randomBytes(32).toString("base64url"),
  SUPER_ADMIN_USER_ID: id, CORS_ORIGINS: origin, RESEND_API_KEY: "", EMAIL_FROM: "" });
const { adminRouter } = await import("../src/routes/admin.js");
const { default: auth } = await import("../src/routes/auth.js");
const { createSession } = await import("../src/security/sessionService.js");
let record, passkey;
const model = mongoose.model("AdminPasskey");
model.exists = async () => Boolean(passkey);
model.findOne = async () => passkey;
model.create = async obj => { passkey = new model(obj); };
model.updateOne = async () => ({ matchedCount: 1 });
User.findById = async () => ({ _id: id, googleId: "fixture", email: "owner@example.test", role: "host" });
Session.create = async obj => (record = new Session(obj));
Session.findOne = async filter => record.sessionIdHash === filter.sessionIdHash ? record : null;
Session.updateOne = async (_, update) => Object.assign(record, update.$set);
Session.findOneAndUpdate = async (filter, update) => {
  if (filter.adminChallenge && !record.adminChallenge) return null;
  const copy = record.toObject();
  for (const k of Object.keys(update.$unset || {})) record[k] = undefined;
  Object.assign(record, update.$set);
  return copy;
};
const { token } = await createSession(id, "google");
app.use(express.json());
app.use("/api/auth", auth);
app.use("/api/admin", adminRouter({}));
app.get("/", (_, res) => res.cookie("codeclash_session", token, { httpOnly: true }).send("<main>Fixture</main>"));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal",
    hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(origin);
  const results = await page.evaluate(async () => {
    const { csrfToken } = await (await fetch("/api/auth/csrf")).json();
    const post = (path, body = {}) => fetch("/api/" + path, { method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(body) });
    const before = await fetch("/api/admin/users");
    const statuses = [before.status];
    for (const stage of ["create", "get"]) {
      const { options } = await (await post("admin/passkey/options")).json();
      const publicKey = stage === "create" ? PublicKeyCredential.parseCreationOptionsFromJSON(options)
        : PublicKeyCredential.parseRequestOptionsFromJSON(options);
      const credential = await navigator.credentials[stage]({ publicKey });
      statuses.push((await post("admin/passkey/verify", credential.toJSON())).status);
      statuses.push((await post("admin/passkey/verify", credential.toJSON())).status);
    }
    const access = await (await fetch("/api/admin/passkey/status")).json();
    statuses.push(Date.parse(access.until) > Date.now());
    statuses.push((await post("auth/logout")).status, (await fetch("/api/auth/me")).status);
    return statuses;
  });
  assert.deepEqual(results, [403, 200, 403, 200, 403, true, 200, 401]);
  console.log("Passkey enrollment, authentication, replay rejection and logout passed.");
} finally {
  await browser.close();
  server.close();
}

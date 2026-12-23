import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { getConfig } from "../config.js";
import { isAccountActive } from "./account.js";
import { normalizeEmail } from "../middleware/requestSecurity.js";
import { logSafeError } from "../middleware/safeErrors.js";
import User from "../models/User.js";
import Session from "../models/Session.js";
import { socketSessionRegistry } from "./socketSessionRegistry.js";

export const mailEnabled = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
const digest = value => createHash("sha256").update(value).digest("hex");

async function send(to, subject, text) {
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text }),
  });
  if (!result.ok) throw new Error("Delivery failed");
}

export function securityNotice(user, message) {
  if (!mailEnabled() || !user?.email || !(user.emailVerifiedAt || user.googleId || user.githubId)) return;
  void send(user.email, "CodeClash account activity", message + "\nIf this was unexpected, review your sessions in Profile.")
    .catch(error => logSafeError(null, error, "security_notice_failed"));
}

export async function issueLink(user) {
  if (!mailEnabled() || !isAccountActive(user) || user.authProvider !== "local" || !user.password) return;
  const token = randomBytes(32).toString("base64url");
  const saved = await User.updateOne({ _id: user._id, email: user.email, tokenVersion: user.tokenVersion }, {
    $set: { recoveryHash: digest(token), recoveryExpires: new Date(Date.now() + 900000) },
  });
  if (!saved.modifiedCount) return;
  const url = getConfig().corsOrigins[0] + "/account-access#" + token;
  const title = user.emailVerifiedAt ? "Reset your CodeClash password" : "Verify your CodeClash email";
  await send(user.email, title, title + " and set a password using this one-time link within 15 minutes.\n" +
    url + "\nIf you did not request this, ignore this email.");
}

export function installAccountMail(router, csrf) {
  router.get("/mail-status", (_req, res) => res.json({ enabled: mailEnabled() }));
  router.post("/request-link", csrf, (req, res) => {
    if (!mailEnabled()) return res.status(503).json({ message: "Email delivery is not configured yet." });
    const email = normalizeEmail(req.body?.email);
    if (email) void User.findOne({ email }).then(issueLink)
      .catch(error => logSafeError(req, error, "account_link_failed"));
    return res.status(202).json({ message: "If a password account exists, check your inbox for a one-time link." });
  });
  router.post("/complete-link", csrf, async (req, res) => {
    const { token, password } = req.body || {};
    if (!mailEnabled() || typeof token !== "string" || !/^[\w-]{43}$/.test(token) ||
      typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: "Use a valid link and a password of at least 12 characters and at most 72 bytes." });
    }
    try {
      const filter = { recoveryHash: digest(token), authProvider: "local", status: "active",
        disabled: { $ne: true }, isActive: { $ne: false }, recoveryExpires: { $gt: new Date() } };
      const invalid = () => res.status(400).json({ message: "Link invalid or expired. Request a new link." });
      if (!await User.exists(filter)) return invalid();
      const hashed = await bcrypt.hash(password, 12);
      filter.recoveryExpires.$gt = new Date();
      const user = await User.findOneAndUpdate(filter, {
        $set: { password: hashed, emailVerifiedAt: new Date() }, $inc: { tokenVersion: 1 },
        $unset: { recoveryHash: 1, recoveryExpires: 1 },
      }, { returnDocument: "after" });
      if (!user) return invalid();
      const sessions = await Session.find({ user: user._id, revokedAt: null }).select("sessionIdHash");
      await Session.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
      for (const session of sessions) socketSessionRegistry.disconnectSession(session.sessionIdHash);
      securityNotice(user, "Your password was set and existing sessions were closed.");
      return res.json({ message: "Email verified and password saved. Sign in again." });
    } catch (error) {
      logSafeError(req, error, "account_link_update_failed");
      return res.status(500).json({ message: "Unable to update account." });
    }
  });
}

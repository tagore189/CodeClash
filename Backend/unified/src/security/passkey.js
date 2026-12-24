import { securityNotice } from "./accountMail.js";
import mongoose from "mongoose";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import Session from "../models/Session.js";
import { getConfig } from "../config.js";

const Passkey = mongoose.model("AdminPasskey", new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, unique: true, required: true },
  id: String, key: Buffer, counter: Number,
}, { timestamps: true }));

export function installPasskey(router, wrap) {
  router.get("/passkey/status", wrap(async (req, res) => {
    const enrolled = Boolean(await Passkey.exists({ owner: req.user._id }));
    res.json({ enrolled, until: req.authSession?.adminUntil || null });
  }));

  router.post("/passkey/options", wrap(async (req, res) => {
    const session = req.authSession;
    const target=req.body?.deleteTarget;
    if(target!==undefined && (typeof target!=="string" || !/^[a-f0-9]{24}$/.test(target) || target===String(req.user._id))) return res.sendStatus(400);
    if (!session) return res.status(403).json({ message: "Sign in with Google again." });
    const rpID = new URL(getConfig().corsOrigins[0]).hostname;
    const key = await Passkey.findOne({ owner: req.user._id });
    if (!key && (session.loginMethod !== "google" || Date.now() - session.createdAt.getTime() > 600000)) {
      return res.status(403).json({ message: "Sign out, then use Google to sign in again and enroll within 10 minutes." });
    }
    const options = key ? await generateAuthenticationOptions({
      rpID, userVerification: "required", allowCredentials: [{ id: key.id }],
    }) : await generateRegistrationOptions({
      rpID, rpName: "CodeClash", userID: Buffer.from(String(req.user._id)), userName: req.user.email,
      authenticatorSelection: { userVerification: "required", residentKey: "preferred" },
    });
    await Session.updateOne({ _id: session._id, revokedAt: null }, { $set: {
      deleteChallengeTarget: target || null, deleteTarget:null, deleteUntil:null,
      adminChallenge: (key ? "login:" : "enroll:") + options.challenge, adminExpires: new Date(Date.now() + 120000),
    } });
    res.json({ options, enroll: !key });
  }));

  router.post("/passkey/verify", wrap(async (req, res) => {
    if (!req.authSession) return res.sendStatus(403);
    const session = await Session.findOneAndUpdate({
      _id: req.authSession._id, user: req.user._id, revokedAt: null,
      adminExpires: { $gt: new Date() }, adminChallenge: { $exists: true },
    }, { $unset: { adminChallenge: 1, adminExpires: 1, deleteChallengeTarget: 1 } }, { returnDocument: "before" });
    if (!session) return res.status(403).json({ message: "Challenge expired. Try again." });
    const [mode, expectedChallenge] = session.adminChallenge.split(":");
    const expectedOrigin = getConfig().corsOrigins[0];
    const options = { response: req.body, expectedChallenge, expectedOrigin,
      expectedRPID: new URL(expectedOrigin).hostname, requireUserVerification: true };
    const owner = req.user._id;
    try {
      if (mode === "enroll" && session.loginMethod === "google") {
        const result = await verifyRegistrationResponse(options);
        if (!result.verified) return res.sendStatus(403);
        const credential = result.registrationInfo.credential;
        await Passkey.create({ owner, id: credential.id, key: Buffer.from(credential.publicKey), counter: credential.counter });
      } else {
        const key = await Passkey.findOne({ owner });
        if (!key || key.id !== req.body.id || mode !== "login") return res.sendStatus(403);
        const result = await verifyAuthenticationResponse({ ...options,
          credential: { id: key.id, publicKey: new Uint8Array(key.key), counter: key.counter } });
        if (!result.verified) return res.sendStatus(403);
        const update = await Passkey.updateOne({ _id: key._id, counter: key.counter },
          { $set: { counter: result.authenticationInfo.newCounter } });
        if (!update.matchedCount) return res.sendStatus(409);
      }
    } catch {
      return res.status(403).json({ message: "Passkey verification failed. Retry with your enrolled device." });
    }
    const until = new Date(Date.now() + 900000);
    await Session.updateOne({ _id: session._id, revokedAt: null }, { $set: { adminUntil: until, ...(mode==="login" && session.deleteChallengeTarget ? {deleteTarget:session.deleteChallengeTarget,deleteUntil:new Date(Date.now()+60000)}:{}) } });
    securityNotice(req.user, mode === "enroll" ? "Your administrator passkey was registered." : "Your administrator dashboard was unlocked.");
    res.json({ until });
  }));

  router.use((req, res, next) => {
    if (!getConfig().isProduction && !getConfig().httpSessionAuthEnabled) return next();
    if (req.authSession?.adminUntil > new Date()) return next();
    return res.status(403).json({ message: "Verify your administrator passkey.", code: "PASSKEY_REQUIRED" });
  });
}

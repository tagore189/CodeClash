import Profile from "../models/Profile.js";
import { createImageStorage } from "../services/imageStorage.js";
import { getConfig } from "../config.js";
import { logSafeError } from "../middleware/safeErrors.js";
import Submission from "../models/Submission.js";
import { securityNotice } from "../security/accountMail.js";
import { installPasskey } from "../security/passkey.js";
import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Challenge from "../models/Challenge.js";
import Session from "../models/Session.js";
import { authenticateToken } from "../middleware/auth.js";
import { isSuperAdmin } from "../security/admin.js";
import { isAccountActive } from "../security/account.js";
import { respondWithInternalError } from "../middleware/safeErrors.js";

const Activity = mongoose.model(
  "AdminActivity",
  new mongoose.Schema({
    actor: mongoose.Schema.Types.ObjectId,
    target: mongoose.Schema.Types.ObjectId,
    email: String,
    action: String,
    at: { type: Date, default: Date.now },
  }),
);
const wrap = (handler) => (req, res, next) => handler(req, res).catch(next);
const active = { disabled: { $ne: true }, isActive: { $ne: false }, status: "active" };
const actions = {
  delete: [{}, {}],
  recover: [{}, {}],
  grant: [{ ...active, role: "participant" }, { role: "host" }],
  approve: [{ ...active, role: "participant", hostRequestedAt: { $ne: null } }, { role: "host" }],
  decline: [{ role: "participant", hostRequestedAt: { $ne: null } }, {}],
  revoke: [{ role: "host" }, { role: "participant" }],
  suspend: [active, { status: "suspended" }],
  restore: [{ status: "suspended", disabled: { $ne: true }, isActive: { $ne: false } }, { status: "active" }],
};

export function adminRouter(io) {
  const router = express.Router();
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  }, authenticateToken);
  router.post(
    "/request-host",
    wrap(async (req, res) => {
      if (!isAccountActive(req.user) || req.user.role !== "participant") return res.sendStatus(403);
      const result = await User.updateOne(
        { _id: req.user._id, ...active, role: "participant", hostRequestedAt: null },
        { $set: { hostRequestedAt: new Date() } },
      );
      return res
        .status(result.modifiedCount ? 201 : 409)
        .json({
          message: result.modifiedCount
            ? "Request submitted for review."
            : "Request already pending or account changed.",
        });
    }),
  );
  router.use((req, res, next) => (isSuperAdmin(req.user) ? next() : res.sendStatus(403)));
  installPasskey(router, wrap);

  router.get(
    "/:view",
    wrap(async (req, res) => {
      const { view } = req.params;
      const page = Number(req.query.page || 1);
      const q = req.query.q ?? "";
      if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 10000 ||
        typeof q !== "string" ||
        q.length > 254
      ) {
        return res.sendStatus(400);
      }
      const filter = {};
      let model = User,
        fields = "email role status purgeAt disabled isActive authProvider hostRequestedAt createdAt";
      if (view === "requests") filter.hostRequestedAt = { $ne: null };
      else if (view === "contests") {
        model = Challenge;
        fields = "title difficulty end createdAt createdBy";
      } else if (view === "activity") {
        model = Activity;
        fields = "actor target email action at";
      } else if (view !== "users") return res.sendStatus(404);
      if (q)
        filter[view === "contests" ? "title" : "email"] = {
          $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          $options: "i",
        };
      const query = model
        .find(filter)
        .select(fields)
        .sort(view === "requests" ? { hostRequestedAt: 1, _id: 1 } : { _id: -1 })
        .skip((page - 1) * 20)
        .limit(20);
      if (view === "contests") query.populate("createdBy", "email");
      const [items, total, pending] = await Promise.all([
        query.lean(),
        model.countDocuments(filter),
        User.countDocuments({ hostRequestedAt: { $ne: null } }),
      ]);
      res.json({ items, total, pending });
    }),
  );

  router.post(
    "/users/:id/:action",
    wrap(async (req, res) => {
      const { id, action } = req.params;
      if (!/^[a-f0-9]{24}$/.test(id) || !Object.hasOwn(actions, action)) return res.sendStatus(400);
      if (id === String(req.user._id)) return res.sendStatus(403);
      const [conditions, changes] = actions[action];
      const revokeSessions = action === "delete" || ["suspend", "revoke"].includes(action);
      const changed = await mongoose.connection.transaction(async (session) => {
        if (action === "delete" || action === "recover") {
          const deleting = action === "delete";
          const filter = deleting ? { purgeAt: null } : { purgeAt: { $gt: new Date() } };
          const account = await User.findOne({ _id: id, ...filter }).session(session);
          if (!account) return false;
          if (deleting) {
            if (!account.email || req.body?.email !== account.email || !req.authSession) return false;
            const proof = await Session.updateOne(
              {
                _id: req.authSession._id,
                user: req.user._id,
                revokedAt: null,
                deleteTarget: id,
                deleteUntil: { $gt: new Date() },
              },
              { $unset: { deleteTarget: 1, deleteUntil: 1 } },
              { session },
            );
            if (!proof.modifiedCount) return false;
            const profile = await Profile.findOne({ userId: id }).session(session);
            if (profile) {
              account.wasPrivate = profile.privateAccount;
              profile.privateAccount = true;
              await profile.save({ session, validateModifiedOnly: true });
            }
            account.previousStatus = account.status;
            account.status = "disabled";
            account.purgeAt = new Date(Date.now() + 30 * 86400000);
            account.hostRequestedAt = undefined;
            account.tokenVersion = (account.tokenVersion || 0) + 1;
            await Session.updateMany(
              { user: id, revokedAt: null },
              { $set: { revokedAt: new Date() } },
              { session },
            );
          } else {
            if (account.wasPrivate !== undefined)
              await Profile.updateOne(
                { userId: id },
                { $set: { privateAccount: account.wasPrivate } },
                { session },
              );
            account.wasPrivate = undefined;
            account.status = account.previousStatus || "suspended";
            account.purgeAt = undefined;
            account.previousStatus = undefined;
          }
          await account.save({ session, validateModifiedOnly: true });
          await Activity.create([{ actor: req.user._id, target: id, email: account.email, action }], {
            session,
          });
          return true;
        }
        const target = await User.findOneAndUpdate(
          { _id: id, ...conditions },
          {
            $set: changes,
            $unset: { hostRequestedAt: 1 },
            ...(revokeSessions ? { $inc: { tokenVersion: 1 } } : {}),
          },
          { session, runValidators: true },
        );
        if (!target) return false;
        if (revokeSessions)
          await Session.updateMany(
            { user: id, revokedAt: null },
            { $set: { revokedAt: new Date() } },
            { session },
          );
        await Activity.create([{ actor: req.user._id, target: id, email: target.email, action }], {
          session,
        });
        return true;
      });
      if (!changed) return res.status(409).json({ message: "Account changed. Refresh and try again." });
      if (revokeSessions) {
        for (const socket of io.sockets.sockets.values()) {
          if (socket.data.userId === id) socket.disconnect(true);
        }
      }
      securityNotice(req.user, "Admin action " + action + " completed for account " + id + ".");
      res.json({ success: true });
    }),
  );
  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    return respondWithInternalError(req, res, error);
  });
  return router;
}

// Keep contest and grading records, but remove the sign-in identity after the grace period.
export async function purgeDueAccounts() {
  const due = await User.find({ status: "disabled", purgeAt: { $lte: new Date() } })
    .select("_id")
    .limit(50)
    .lean();
  for (const { _id } of due) {
    if (String(_id) === process.env.SUPER_ADMIN_USER_ID) continue;
    const image = await mongoose.connection.transaction(async (session) => {
      const account = await User.findOneAndDelete(
        { _id, status: "disabled", purgeAt: { $lte: new Date() } },
        { session },
      );
      if (!account) return;
      const profile = await Profile.findOneAndDelete({ userId: _id }, { session });
      await Session.deleteMany({ user: _id }, { session });
      await Submission.updateMany({ user: _id }, { $set: { username: "Deleted participant" } }, { session });
      await Activity.updateMany({ target: _id }, { $set: { email: "Deleted account" } }, { session });
      await Activity.create([{ target: _id, action: "purged", email: "Deleted account" }], { session });
      return profile?.avatarAssetId;
    });
    if (image)
      await createImageStorage(getConfig())
        .deleteAsset(image)
        .catch((error) => logSafeError(null, error, "deleted_profile_image_cleanup_failed"));
  }
}

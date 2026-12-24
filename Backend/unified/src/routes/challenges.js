import {publicChallenge} from "../services/reveal.js";
import express from "express";
import Challenge from "../models/Challenge.js";
import { removeStoredUpload, uploadImage } from "../middleware/upload.js";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import { validateLegacyChallengeBody, isValidObjectId } from "../middleware/inputValidation.js";
import { createRateLimiter, authenticatedUserKey } from "../middleware/rateLimit.js";
import { logSafeError, respondWithInternalError } from "../middleware/safeErrors.js";
import { getConfig } from "../config.js";
import { createImageStorage } from "../services/imageStorage.js";

const router = express.Router();
const requireHost = [authenticateToken, requireRole("host")];
const challengeMutationLimiter = createRateLimiter({
  name: "challenge-mutation-user",
  windowMs: 60000,
  limit: 30,
  keyGenerator: authenticatedUserKey,
});
const deadlineReassignmentLimiter = createRateLimiter({
  name: "deadline-reassignment-user",
  windowMs: 3600000,
  limit: 3,
  keyGenerator: authenticatedUserKey,
});

router.get("/mine", ...requireHost, async(req,res,next)=>{try{
  const data=await Challenge.find({createdBy:req.user._id}).sort({createdAt:-1}).limit(500);
  res.set("Cache-Control","no-store").json({data});
  }catch(e){next(e);}
});

router.get("/", async (_req, res) => {
  try {
    const items = await Challenge.find().sort({ createdAt: -1 }).limit(500);
    res.json({ success: true, count: items.length, data: items.map(publicChallenge) });
  } catch (error) {
    return respondWithInternalError(_req, res, error, { message: "Unable to list challenges." });
  }
});

router.post("/", ...requireHost, challengeMutationLimiter, ...uploadImage("image"), async (req, res) => {
  try {
    const {revealAt,...fields}=req.body || {};
    const validationError = validateLegacyChallengeBody(fields);
    if(revealAt!==undefined && (typeof revealAt!=="string" || !(Date.parse(revealAt)>Date.now()) || !(fields.end instanceof Date && fields.end.getTime()>Date.parse(revealAt)))){
      await removeStoredUpload(req.file,req);
      return res.status(400).json({message:"Reveal must be in the future and before the deadline."});
    }
    if (validationError) {
      await removeStoredUpload(req.file, req);
      return res.status(400).json({ success: false, message: validationError });
    }
    const { title, description, difficulty, end, files } = fields;
    
    // Handle image upload
    let imagePath = null;
    if (req.file) {
      imagePath = req.file.asset?.url || `/uploads/images/${req.file.filename}`;
    }
    
    const created = await Challenge.create({ 
      ...(revealAt?{revealAt}:{}),
      createdBy: req.user._id,
      title, 
      description, 
      difficulty, 
      end, 
      files,
      image: imagePath,
      imageAssetId: req.file?.asset?.publicId || null,
    });
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    await removeStoredUpload(req.file, req);
    return respondWithInternalError(req, res, error, {
      message: "Unable to create challenge.",
      clientErrorMessage: "Invalid challenge data.",
      status: 400,
    });
  }
});

// DELETE a challenge by ID
router.delete("/:id", ...requireHost, challengeMutationLimiter, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid challenge identifier" });
  }
  try {
    const { id } = req.params;
    const deleted = await Challenge.findOneAndDelete({
      _id: id,
      createdBy: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, error: "Challenge not found" });
    }
    if (deleted.imageAssetId) {
      await createImageStorage(getConfig()).deleteAsset(deleted.imageAssetId).catch((error) => logSafeError(req, error, "deleted_challenge_image_cleanup_failed"));
    }
    return res.json({ success: true, data: deleted, message: "Challenge deleted" });
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to delete challenge.",
      field: "error",
    });
  }
});

// UPDATE a challenge by ID
router.delete("/:id/image", ...requireHost, challengeMutationLimiter, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, error: "Invalid challenge identifier" });
  }
  try {
    const current = await Challenge.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!current) return res.status(404).json({ success: false, error: "Challenge not found or not owned by this host" });
    const deletedAssetId = current.imageAssetId;
    const updated = await Challenge.findOneAndUpdate(
      { _id: req.params.id, createdBy: req.user._id, imageAssetId: deletedAssetId ?? null },
      { $set: { image: null, imageAssetId: null } },
      { returnDocument: "after", runValidators: true },
    );
    if (!updated) return res.status(409).json({ success: false, error: "Challenge image changed concurrently; retry the deletion." });
    if (deletedAssetId) {
      await createImageStorage(getConfig()).deleteAsset(deletedAssetId)
        .catch((error) => logSafeError(req, error, "deleted_challenge_image_cleanup_failed"));
    }
    return res.json({ success: true, data: updated });
  } catch (error) {
    return respondWithInternalError(req, res, error, { message: "Unable to delete challenge image.", field: "error" });
  }
});

router.put("/:id", ...requireHost, challengeMutationLimiter, ...uploadImage("image"), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, error: "Invalid challenge identifier" });
  }
  const validationError = validateLegacyChallengeBody(req.body, { partial: true });
  if (validationError) {
    await removeStoredUpload(req.file, req);
    return res.status(400).json({ success: false, error: validationError });
  }
  try {
    const { id } = req.params;
    const { title, description, difficulty, end, files } = req.body;
    const existing = req.file ? await Challenge.findOne({ _id: id, createdBy: req.user._id }) : null;
    if (req.file && !existing) {
      await removeStoredUpload(req.file, req);
      return res.status(404).json({ success: false, error: "Challenge not found or not owned by this host" });
    }
    const update = {};
    for (const [field, value] of Object.entries({ title, description, difficulty, end, files })) {
      if (value !== undefined) update[field] = value;
    }
    if (req.file) {
      update.image = req.file.asset?.url || `/uploads/images/${req.file.filename}`;
      update.imageAssetId = req.file.asset?.publicId || null;
    }
    const updateFilter = { _id: id, createdBy: req.user._id };
    if(end!==undefined) updateFilter.$or=[{revealAt:null},{revealAt:{$lt:end}}];
    if (req.file) updateFilter.imageAssetId = existing.imageAssetId ?? null;
    const updated = await Challenge.findOneAndUpdate(
      updateFilter,
      { $set: update },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) {
      await removeStoredUpload(req.file, req);
      if (req.file) {
        return res.status(409).json({ success: false, error: "Challenge image changed concurrently; retry the upload." });
      }
      return res.status(404).json({ success: false, error: "Challenge not found or not owned by this host" });
    }
    if (req.file?.asset?.provider === "cloudinary" && existing.imageAssetId && existing.imageAssetId !== updated.imageAssetId) {
      await createImageStorage(getConfig()).deleteAsset(existing.imageAssetId).catch((error) => logSafeError(req, error, "replaced_challenge_image_cleanup_failed"));
    }
    return res.json({ success: true, data: updated });
  } catch (error) {
    await removeStoredUpload(req.file, req);
    return respondWithInternalError(req, res, error, {
      message: "Unable to update challenge.",
      clientErrorMessage: "Invalid challenge data.",
      status: 400,
      field: "error",
    });
  }
});

// Reassign deadlines starting this week, 2-week gap between each
router.patch("/reassign-deadlines", ...requireHost, deadlineReassignmentLimiter, async (req, res) => {
  if (req.body && Object.keys(req.body).length > 0) {
    return res.status(400).json({ success: false, message: "This operation does not accept a request body" });
  }
  try {
    const challenges = await Challenge.find({ createdBy: req.user._id }).sort({ createdAt: 1 });
    // Start of current week (Monday 00:00)
    const now = new Date();
    const day = now.getDay(); // 0 (Sun) - 6 (Sat)
    const diffToMonday = (day + 6) % 7; // days since Monday
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(startOfWeek.getDate() - diffToMonday);

    const twoWeeksMs = 14 * 24 * 60 * 60 * 1000;

    const updates = await Promise.all(
      challenges.map(async (c, index) => {
        const end = new Date(startOfWeek.getTime() + (index + 1) * twoWeeksMs);
        if(c.revealAt) return c;
        c.end = end;
        return c.save();
      })
    );

    return res.json({ success: true, count: updates.length, data: updates });
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to reassign challenge deadlines.",
      field: "error",
    });
  }
});

export default router;



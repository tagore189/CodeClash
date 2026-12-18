import express from "express";
import Challenge from "../models/Challenge.js";
import { removeUploadedFile, uploadImage } from "../middleware/upload.js";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import { validateLegacyChallengeBody, isValidObjectId } from "../middleware/inputValidation.js";
import { createRateLimiter, authenticatedUserKey } from "../middleware/rateLimit.js";
import { respondWithInternalError } from "../middleware/safeErrors.js";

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

router.get("/", async (_req, res) => {
  try {
    const items = await Challenge.find().sort({ createdAt: -1 }).limit(500);
    res.json({ success: true, count: items.length, data: items });
  } catch (error) {
    return respondWithInternalError(_req, res, error, { message: "Unable to list challenges." });
  }
});

router.post("/", ...requireHost, challengeMutationLimiter, ...uploadImage("image"), async (req, res) => {
  try {
    const validationError = validateLegacyChallengeBody(req.body);
    if (validationError) {
      await removeUploadedFile(req.file, req);
      return res.status(400).json({ success: false, message: validationError });
    }
    const { title, description, difficulty, end, files } = req.body;
    
    // Handle image upload
    let imagePath = null;
    if (req.file) {
      imagePath = `/uploads/images/${req.file.filename}`;
    }
    
    const created = await Challenge.create({ 
      createdBy: req.user._id,
      title, 
      description, 
      difficulty, 
      end, 
      files,
      image: imagePath
    });
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    await removeUploadedFile(req.file, req);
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
    return res.json({ success: true, data: deleted, message: "Challenge deleted" });
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to delete challenge.",
      field: "error",
    });
  }
});

// UPDATE a challenge by ID
router.put("/:id", ...requireHost, challengeMutationLimiter, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, error: "Invalid challenge identifier" });
  }
  const validationError = validateLegacyChallengeBody(req.body, { partial: true });
  if (validationError) {
    return res.status(400).json({ success: false, error: validationError });
  }
  try {
    const { id } = req.params;
    const { title, description, difficulty, end, files } = req.body;
    const update = {};
    for (const [field, value] of Object.entries({ title, description, difficulty, end, files })) {
      if (value !== undefined) update[field] = value;
    }
    const updated = await Challenge.findOneAndUpdate(
      { _id: id, createdBy: req.user._id },
      { $set: update },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, error: "Challenge not found or not owned by this host" });
    }
    return res.json({ success: true, data: updated });
  } catch (error) {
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



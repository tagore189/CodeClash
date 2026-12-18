import express from "express";
import Profile from "../models/Profile.js";
import { authenticateToken } from "../middleware/auth.js";
import { isValidObjectId, validateProfileBody } from "../middleware/inputValidation.js";
import { createRateLimiter, authenticatedUserKey } from "../middleware/rateLimit.js";
import { logSafeError, respondWithInternalError } from "../middleware/safeErrors.js";
import { removeStoredUpload, uploadImage } from "../middleware/upload.js";
import { getConfig } from "../config.js";
import { createImageStorage } from "../services/imageStorage.js";
import { requireOnlyFields } from "../middleware/requestSecurity.js";

const router = express.Router();
const profileMutationLimiter = createRateLimiter({
  name: "profile-mutation-user",
  windowMs: 60000,
  limit: 30,
  keyGenerator: authenticatedUserKey,
});
const profileUploadLimiter = createRateLimiter({
  name: "profile-upload-user",
  windowMs: 3600000,
  limit: 10,
  keyGenerator: authenticatedUserKey,
});

router.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  return next();
});

// Create or update profile
router.post("/", authenticateToken, profileMutationLimiter, async (req, res) => {
  const validationError = validateProfileBody(req.body);
  if (validationError) return res.status(400).json({ error: validationError });
  try {
    const { username, bio, privateAccount, avatar, socialLinks, skills, location, website } = req.body;

    // Check if profile already exists for this user
    let profile = await Profile.findOne({ userId: req.user._id });
    
    if (profile) {
      // Update existing profile
      for (const [field, value] of Object.entries({
        username: username.trim(),
        bio,
        privateAccount,
        avatar,
        socialLinks,
        skills,
        location,
        website,
      })) {
        if (value !== undefined) profile[field] = value;
      }
      await profile.save();
    } else {
      // Create new profile
      profile = new Profile({
        userId: req.user._id,
        username: username.trim(),
        bio,
        privateAccount,
        avatar,
        socialLinks: socialLinks || {},
        skills: skills || [],
        location,
        website
      });
      await profile.save();
    }

    res.status(201).json(profile);
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to save profile.",
      clientErrorMessage: "Invalid profile data.",
      field: "error",
    });
  }
});

// Get current user's profile
router.get("/me", authenticateToken, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.user._id });
    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }
    res.json(profile);
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to load profile.",
      field: "error",
    });
  }
});

// Get profile by user ID
router.get("/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isValidObjectId(userId)) {
      return res.status(400).json({ error: "Invalid profile identifier" });
    }
    const profile = await Profile.findOne({ userId, privateAccount: false })
      .populate('userId', 'username');
    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }
    res.json(profile);
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to load profile.",
      field: "error",
    });
  }
});

// Get all profiles (public profiles only)
router.get("/", async (req, res) => {
  try {
    const profiles = await Profile.find({ privateAccount: false })
      .populate('userId', 'username')
      .sort({ createdAt: -1 })
      .limit(500);
    res.json(profiles);
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to list profiles.",
      field: "error",
    });
  }
});

// Upload profile picture
router.post("/upload-profile-pic", authenticateToken, profileUploadLimiter, ...uploadImage("profilePic"), async (req, res) => {
  if (!requireOnlyFields(req.body || {}, new Set())) {
    await removeStoredUpload(req.file, req);
    return res.status(400).json({ error: "Unexpected upload fields" });
  }
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const fileUrl = req.file.asset?.url || `/uploads/images/${req.file.filename}`;

    // Update or create profile with new avatar
    let profile = await Profile.findOne({ userId: req.user._id });
    const previousAssetId = profile?.avatarAssetId;
    if (profile) {
      const updated = await Profile.findOneAndUpdate(
        { _id: profile._id, userId: req.user._id, avatarAssetId: previousAssetId ?? null },
        { $set: { avatar: fileUrl, avatarAssetId: req.file.asset?.publicId || null } },
        { returnDocument: "after", runValidators: true },
      );
      if (!updated) {
        await removeStoredUpload(req.file, req);
        return res.status(409).json({ error: "Profile image changed concurrently; retry the upload." });
      }
      profile = updated;
    } else {
      profile = new Profile({
        userId: req.user._id,
        avatar: fileUrl,
        avatarAssetId: req.file.asset?.publicId || null,
        username: (req.user.email || "participant").split('@')[0]
      });
      await profile.save();
    }

    if (previousAssetId && previousAssetId !== profile.avatarAssetId) {
      await createImageStorage(getConfig()).deleteAsset(previousAssetId).catch((error) => logSafeError(req, error, "replaced_profile_image_cleanup_failed"));
    }

    res.json({ message: "Profile picture uploaded successfully", avatar: fileUrl });
  } catch (error) {
    await removeStoredUpload(req.file, req);
    return respondWithInternalError(req, res, error, {
      message: "Unable to update profile image.",
      field: "error",
    });
  }
});

router.delete("/avatar", authenticateToken, profileMutationLimiter, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.user._id });
    if (!profile) return res.status(404).json({ error: "Profile not found" });
    const previousAssetId = profile.avatarAssetId;
    const updated = await Profile.findOneAndUpdate(
      { _id: profile._id, userId: req.user._id, avatarAssetId: previousAssetId ?? null },
      { $set: { avatar: null, avatarAssetId: null } },
      { returnDocument: "after", runValidators: true },
    );
    if (!updated) return res.status(409).json({ error: "Profile image changed concurrently; retry the deletion." });
    if (previousAssetId) {
      await createImageStorage(getConfig()).deleteAsset(previousAssetId)
        .catch((error) => logSafeError(req, error, "deleted_profile_image_cleanup_failed"));
    }
    return res.json({ message: "Profile picture deleted successfully" });
  } catch (error) {
    return respondWithInternalError(req, res, error, { message: "Unable to delete profile image.", field: "error" });
  }
});

export default router;

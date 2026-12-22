import express from "express";
import Submission from "../models/Submission.js";
import Challenge from "../models/Challenge.js";
import { authenticateToken, requireRole } from "../middleware/auth.js";
import {
  isValidObjectId,
  validateGradeBody,
  validateLegacySubmissionBody,
} from "../middleware/inputValidation.js";
import { createRateLimiter, authenticatedUserKey } from "../middleware/rateLimit.js";
import { respondWithInternalError } from "../middleware/safeErrors.js";

const router = express.Router();
const submissionMutationLimiter = createRateLimiter({
  name: "submission-mutation-user",
  windowMs: 60000,
  limit: 120,
  keyGenerator: authenticatedUserKey,
});
const gradingLimiter = createRateLimiter({
  name: "grading-user",
  windowMs: 60000,
  limit: 60,
  keyGenerator: authenticatedUserKey,
});

router.get("/", authenticateToken, async (req, res) => {
  try {
    const filter = req.user.role === "host"
      ? { contest: { $in: await Challenge.distinct("_id", { createdBy: req.user._id }) } }
      : { user: req.user._id };
    const rows = await Submission.find(filter)
      .populate("contest", "title level")
      .populate("user", "username")
      .sort({ submittedAt: -1 })
      .limit(500)
      .lean();
    
    res.json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    return respondWithInternalError(req, res, error, { message: "Unable to list submissions." });
  }
});

// Check if a user has already participated in a contest
router.get("/check", authenticateToken, async (req, res) => {
  try {
    const { contestId } = req.query;
    if (
      !Object.keys(req.query || {}).every((key) => key === "contestId") ||
      !isValidObjectId(contestId)
    ) {
      return res.status(400).json({ message: "contestId must be a valid identifier" });
    }
    const exists = await Submission.exists({ user: req.user._id, contest: contestId });
    res.json({ exists: !!exists });
  } catch (error) {
    return respondWithInternalError(req, res, error, { message: "Unable to check submission status." });
  }
});

router.post("/", authenticateToken, requireRole("participant"), submissionMutationLimiter, async (req, res) => {
  try {
    const validationError = validateLegacySubmissionBody(req.body);
    if (validationError) return res.status(400).json({ message: validationError });
    const { contestId, htmlCode, cssCode, jsCode, level } = req.body;

    // Check if contest exists
    const contest = await Challenge.findById(contestId);
    if (!contest) {
      return res.status(404).json({ message: "Contest not found" });
    }
    if (contest.end && new Date(contest.end).getTime() <= Date.now()) {
      return res.status(422).json({ message: "This contest has ended" });
    }

    // Check for existing submission
    const existingSubmission = await Submission.findOne({ 
      user: req.user._id,
      contest: contestId 
    });
    
    if (existingSubmission && existingSubmission.status === 'Submitted') {
      return res.status(400).json({ message: "You have already submitted for this contest" });
    }

    // Create or update submission with proper validation
    const username = req.user.username ||
      req.user.profile?.fullName ||
      req.user.email?.split("@")[0] ||
      "Participant";
    const submissionData = {
      username,
      htmlCode: htmlCode || "",
      cssCode: cssCode || "",
      jsCode: jsCode || "",
      level: level || "Beginner",
      status: 'Submitted',
      score: null,
      evaluated: false,
      submittedAt: new Date(),
    };

    let submission;
    if (existingSubmission) {
      submission = await Submission.findOneAndUpdate(
        {
          _id: existingSubmission._id,
          user: req.user._id,
          contest: contestId,
          status: { $ne: "Submitted" },
        },
        { $set: submissionData },
        { returnDocument: "after", runValidators: true },
      );
    } else {
      submissionData.user = req.user._id;
      submissionData.contest = contestId;
      submissionData.startedAt = new Date();
      submission = await Submission.create(submissionData);
    }
    
    // A competing finalization can invalidate the conditional update after
    // our initial read. Never acknowledge a write that did not occur.
    if (!submission) {
      return res.status(400).json({ message: "You have already submitted for this contest" });
    }
    res.status(201).json({ success: true, data: submission });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "Submission changed concurrently. Check your result or retry." });
    }
    return respondWithInternalError(req, res, error, {
      message: "Unable to submit work.",
      clientErrorMessage: "Invalid submission data.",
    });
  }
});

router.post("/:id/grade", authenticateToken, requireRole("host"), gradingLimiter, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid submission identifier" });
  }
  const validationError = validateGradeBody(req.body);
  if (validationError) return res.status(400).json({ message: validationError });
  try {
    const { id } = req.params;
    const { score } = req.body;
    const ownedChallengeIds = await Challenge.distinct("_id", { createdBy: req.user._id });
    const updated = await Submission.findOneAndUpdate(
      { _id: id, contest: { $in: ownedChallengeIds }, status: "Submitted" },
      { $set: { score, evaluated: true } },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: "Submission not found" });
    res.json({ success: true, data: updated });
  } catch (error) {
    return respondWithInternalError(req, res, error, { message: "Unable to grade submission." });
  }
});

export default router;



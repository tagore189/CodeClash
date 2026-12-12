import express from "express";
import Submission from "../models/Submission.js";
import Challenge from "../models/Challenge.js";
import { authenticateToken, requireRole } from "../middleware/auth.js";

const router = express.Router();

router.get("/", authenticateToken, async (req, res) => {
  try {
    const filter = req.user.role === "host"
      ? { contest: { $in: await Challenge.distinct("_id", { createdBy: req.user._id }) } }
      : { user: req.user._id };
    const rows = await Submission.find(filter)
      .populate("contest", "title level")
      .populate("user", "username")
      .sort({ submittedAt: -1 })
      .lean();
    
    res.json({ success: true, count: rows.length, data: rows });
  } catch (e) {
    console.error("❌ Error fetching submissions:", e);
    res.status(500).json({ message: e.message });
  }
});

// Check if a user has already participated in a contest
router.get("/check", authenticateToken, async (req, res) => {
  try {
    const { contestId } = req.query;
    if (!contestId) return res.status(400).json({ message: "contestId is required" });
    const exists = await Submission.exists({ user: req.user._id, contest: contestId });
    res.json({ exists: !!exists });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.post("/", authenticateToken, requireRole("participant"), async (req, res) => {
  try {
    const { contestId, htmlCode, cssCode, jsCode, level } = req.body;
    
    if (!contestId || contestId === 'null' || contestId === null) {
      return res.status(400).json({ message: "Valid contestId is required" });
    }

    // Check if contest exists
    const contest = await Challenge.findById(contestId);
    if (!contest) {
      return res.status(404).json({ message: "Contest not found" });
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
      submittedAt: new Date(),
    };

    let submission;
    if (existingSubmission) {
      submission = await Submission.findByIdAndUpdate(
        existingSubmission._id,
        submissionData,
        { returnDocument: "after", runValidators: true },
      );
    } else {
      submissionData.user = req.user._id;
      submissionData.contest = contestId;
      submissionData.startedAt = new Date();
      submission = await Submission.create(submissionData);
    }
    
    res.status(201).json({ success: true, data: submission });
  } catch (e) {
    console.error("❌ Submission error:", e);
    res.status(500).json({ message: e.message });
  }
});

router.post("/:id/grade", authenticateToken, requireRole("host"), async (req, res) => {
  try {
    const { id } = req.params;
    const { score } = req.body;
    if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 100) {
      return res.status(400).json({ message: "Score must be a number from 0 to 100" });
    }
    const ownedChallengeIds = await Challenge.distinct("_id", { createdBy: req.user._id });
    const updated = await Submission.findOneAndUpdate(
      { _id: id, contest: { $in: ownedChallengeIds } },
      { score, evaluated: true },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: "Submission not found" });
    res.json({ success: true, data: updated });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

export default router;



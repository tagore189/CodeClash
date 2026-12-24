import express from "express";
import Submission from "../models/Submission.js";
import { respondWithInternalError } from "../middleware/safeErrors.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const graded = await Submission.find({ evaluated: true, status: "Submitted" })
      .select("username score submittedAt contest user")
      .populate("user", "username")
      .populate("contest", "title difficulty")
      .sort({ score: -1, submittedAt: 1 })
      .limit(500)
      .lean();
    const data = graded.map((submission) => ({
      _id: submission._id,
      username: submission.user?.username || submission.username,
      score: submission.score,
      submittedAt: submission.submittedAt,
      contest: submission.contest,
    }));
    return res.json({ success: true, count: data.length, data });
  } catch (error) {
    return respondWithInternalError(req, res, error, {
      message: "Unable to load leaderboard.",
    });
  }
});

export default router;



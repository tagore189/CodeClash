import express from "express";
import Submission from "../models/Submission.js";

const router = express.Router();

router.get("/", async (_req, res) => {
  const graded = await Submission.find({ evaluated: true })
    .select("username score submittedAt contest user")
    .populate("user", "username")
    .populate("contest", "title difficulty")
    .sort({ score: -1, submittedAt: 1 })
    .lean();
  const data = graded.map((submission) => ({
    _id: submission._id,
    username: submission.user?.username || submission.username,
    score: submission.score,
    submittedAt: submission.submittedAt,
    contest: submission.contest,
  }));
  res.json({ success: true, count: data.length, data });
});

export default router;



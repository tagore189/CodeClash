import express from "express";
import Submission from "../models/Submission.js";

const router = express.Router();

router.get("/", async (_req, res) => {
  const graded = await Submission.find({ evaluated: true })
    .populate("user", "username email")
    .populate("contest", "title difficulty")
    .sort({ score: -1, submittedAt: 1 });
  res.json({ success: true, count: graded.length, data: graded });
});

export default router;



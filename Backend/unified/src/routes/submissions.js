import express from "express";
import Submission from "../models/Submission.js";
import Challenge from "../models/Challenge.js";
import User from "../models/User.js";

const router = express.Router();

router.get("/", async (_req, res) => {
  const rows = await Submission.find()
    .populate("contest", "title level")
    .populate("user", "username email")
    .sort({ submittedAt: -1 });
  res.json({ success: true, count: rows.length, data: rows });
});

// Check if a user has already participated in a contest
router.get("/check", async (req, res) => {
  try {
    const { userId, username, contestId } = req.query;
    if ((!userId && !username) || !contestId) return res.json({ exists: false });
    let resolvedUserId = userId;
    if (!resolvedUserId && username) {
      const u = await User.findOne({ username });
      resolvedUserId = u?._id;
    }
    if (!resolvedUserId) return res.json({ exists: false });
    const exists = await Submission.exists({ user: resolvedUserId, contest: contestId });
    res.json({ exists: !!exists });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.post("/", async (req, res) => {
  try {
    const { userId, username, email, contestId, htmlCode, cssCode, jsCode, level, startedAt } = req.body;
    if ((!userId && !username) || !contestId) return res.status(400).json({ message: "userId/username and contestId required" });

    const exists = userId ? await Submission.findOne({ user: userId, contest: contestId }) : null;
    if (exists) return res.status(400).json({ message: "You have already submitted for this contest" });

    let resolvedUserId = userId;
    if (!resolvedUserId && (username || email)) {
      const query = email ? { email } : { username };
      let userDoc = await User.findOne(query);
      if (!userDoc) {
        // Create user with a temporary password for submissions
        userDoc = await User.create({ 
          username: username || undefined, 
          email: email || undefined,
          password: 'temp_password_for_submission',
          authProvider: 'submission'
        });
      }
      resolvedUserId = userDoc._id;
    }

    const submission = await Submission.create({
      user: resolvedUserId,
      username,
      contest: contestId,
      htmlCode: htmlCode || "",
      cssCode: cssCode || "",
      jsCode: jsCode || "",
      level: level || "Beginner",
      startedAt: startedAt ? new Date(startedAt) : undefined,
      submittedAt: new Date(),
    });
    res.status(201).json({ success: true, data: submission });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.post("/:id/grade", async (req, res) => {
  try {
    const { id } = req.params;
    const { score } = req.body;
    const updated = await Submission.findByIdAndUpdate(
      id,
      { score, evaluated: true },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: "Submission not found" });
    res.json({ success: true, data: updated });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

export default router;



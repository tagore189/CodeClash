import express from "express";
import Submission from "../models/Submission.js";
import Challenge from "../models/Challenge.js";
import User from "../models/User.js";

const router = express.Router();

router.get("/", async (_req, res) => {
  try {
    const rows = await Submission.find()
      .populate("contest", "title level")
      .populate("user", "username email")
      .sort({ submittedAt: -1 })
      .lean(); // Use lean() for better performance and to get plain objects
    
    // Log what we're returning to verify data
    console.log(`📤 Returning ${rows.length} submissions`);
    if (rows.length > 0) {
      console.log("📋 Sample submission:", {
        id: rows[0]._id,
        username: rows[0].username,
        hasHtmlCode: !!rows[0].htmlCode,
        hasCssCode: !!rows[0].cssCode,
        hasJsCode: !!rows[0].jsCode,
        htmlCodeLength: rows[0].htmlCode?.length || 0,
        cssCodeLength: rows[0].cssCode?.length || 0,
        jsCodeLength: rows[0].jsCode?.length || 0
      });
    }
    
    res.json({ success: true, count: rows.length, data: rows });
  } catch (e) {
    console.error("❌ Error fetching submissions:", e);
    res.status(500).json({ message: e.message });
  }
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
    
    // Enhanced validation
    console.log("📥 Received submission:", { userId, username, email, contestId, level });
    
    if (!contestId || contestId === 'null' || contestId === null) {
      return res.status(400).json({ message: "Valid contestId is required" });
    }

    if ((!userId || userId === 'null') && (!username || username === 'null')) {
      return res.status(400).json({ message: "Valid userId or username is required" });
    }

    // Check if contest exists
    const contest = await Challenge.findById(contestId);
    if (!contest) {
      return res.status(404).json({ message: "Contest not found" });
    }

    let resolvedUserId = userId && userId !== 'null' ? userId : null;
    
    // Handle user resolution
    if (!resolvedUserId && (username || email)) {
      const query = email ? { email } : { username };
      let userDoc = await User.findOne(query);
      if (!userDoc) {
        // Create user with a temporary password for submissions
        userDoc = await User.create({ 
          username: username || `user_${Date.now()}`, 
          email: email || undefined,
          password: 'temp_password_for_submission',
          authProvider: 'submission'
        });
      }
      resolvedUserId = userDoc._id;
    }

    if (!resolvedUserId) {
      return res.status(400).json({ message: "Could not resolve user ID" });
    }

    // Check for existing submission
    const existingSubmission = await Submission.findOne({ 
      user: resolvedUserId, 
      contest: contestId 
    });
    
    if (existingSubmission) {
      return res.status(400).json({ message: "You have already submitted for this contest" });
    }

    // Create submission with proper validation
    const submissionData = {
      user: resolvedUserId,
      username: username || `user_${Date.now()}`,
      contest: contestId,
      htmlCode: htmlCode || "",
      cssCode: cssCode || "",
      jsCode: jsCode || "",
      level: level || "Beginner",
      startedAt: startedAt ? new Date(startedAt) : new Date(),
      submittedAt: new Date(),
    };

    console.log("📤 Creating submission:", submissionData);
    
    const submission = await Submission.create(submissionData);
    res.status(201).json({ success: true, data: submission });
  } catch (e) {
    console.error("❌ Submission error:", e);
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



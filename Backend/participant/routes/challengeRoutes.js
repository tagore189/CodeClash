// routes/challengeRoutes.js
import express from "express";
import mongoose from "mongoose";
import Challenge from "../models/Challenge.js";

const router = express.Router();

// GET all challenges
router.get("/", async (req, res) => {
  try {
    const challenges = await Challenge.find().sort({ createdAt: -1 });
    res.json({
      success: true,
      count: challenges.length,
      data: challenges
    });
  } catch (err) {
    console.error("GET /challenges error:", err);
    res.status(500).json({
      success: false,
      error: "Server error while fetching challenges"
    });
  }
});

// POST new challenge
router.post("/", async (req, res) => {
  const { title, description, difficulty, end } = req.body;

  if (!title || !description) {
    return res.status(400).json({
      success: false,
      error: "Title and description are required"
    });
  }

  try {
    const newChallenge = new Challenge({
      title,
      description,
      difficulty: difficulty || "Easy",
      end: end || Date.now() + 7 * 24 * 60 * 60 * 1000
    });

    const savedChallenge = await newChallenge.save();
    res.status(201).json({
      success: true,
      data: savedChallenge
    });
  } catch (err) {
    console.error("POST /challenges error:", err);
    res.status(500).json({
      success: false,
      error: "Server error while saving challenge"
    });
  }
});

// DELETE challenge
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid challenge ID"
      });
    }

    const deleted = await Challenge.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: "Challenge not found"
      });
    }

    res.json({
      success: true,
      data: deleted,
      message: "Challenge deleted"
    });
  } catch (err) {
    console.error("DELETE error:", err);
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

export default router;

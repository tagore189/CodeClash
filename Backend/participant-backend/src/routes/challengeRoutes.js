const express = require("express");
const router = express.Router();
const { createChallenge, getChallenges } = require("../controllers/challengeController");
const Challenge = require("../models/challengeModel");

// POST create new challenge
router.post("/", createChallenge);

// GET all challenges
router.get("/", getChallenges);

// GET latest challenge
router.get("/current", async (req, res) => {
  try {
    const currentChallenge = await Challenge.findOne().sort({ createdAt: -1 });

    if (!currentChallenge) {
      return res.status(404).json({ message: "No live challenge available" });
    }

    res.json({
      title: currentChallenge.title || "CORE CHALLENGE",
      prompt: currentChallenge.prompt,
      description: currentChallenge.description,
      endTime: currentChallenge.endTime
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;

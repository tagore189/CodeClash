import express from "express";
import Challenge from "../models/Challenge.js";
import mongoose from "mongoose";
import upload from "../middleware/upload.js";

const router = express.Router();

// GET all challenges
router.get("/", async (req, res) => {
  try {
    const challenges = await Challenge.find().sort({ createdAt: -1 });
    res.json({ success: true, count: challenges.length, data: challenges });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: "Server error fetching challenges" });
  }
});

// POST new challenge with image upload
router.post("/", upload.single('image'), async (req, res) => {
  const { title, description, difficulty, end } = req.body;
  if (!title || !description) 
    return res.status(400).json({ success: false, error: "Title & description required" });

  try {
    // Convert 'end' to Date object, or default to 7 days from now
    const endDate = end ? new Date(end) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Handle image upload
    let imagePath = null;
    if (req.file) {
      imagePath = `/uploads/images/${req.file.filename}`;
    }

    const newChallenge = new Challenge({ 
      title, 
      description, 
      difficulty: difficulty || "Easy",
      end: endDate,
      image: imagePath
    });

    const saved = await newChallenge.save();
    res.status(201).json({ success: true, data: saved });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: "Server error saving challenge" });
  }
});

// DELETE challenge
router.delete("/:id", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) 
    return res.status(400).json({ success: false, error: "Invalid ID" });

  try {
    const deleted = await Challenge.findByIdAndDelete(req.params.id);
    if (!deleted) 
      return res.status(404).json({ success: false, error: "Challenge not found" });
    res.json({ success: true, data: deleted, message: "Deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: "Server error deleting challenge" });
  }
});

export default router;

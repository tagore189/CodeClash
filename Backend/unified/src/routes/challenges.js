import express from "express";
import Challenge from "../models/Challenge.js";
import upload from "../middleware/upload.js";
import { authenticateToken, requireRole } from "../middleware/auth.js";

const router = express.Router();
const requireHost = [authenticateToken, requireRole("host")];

router.get("/", async (_req, res) => {
  const items = await Challenge.find().sort({ createdAt: -1 });
  res.json({ success: true, count: items.length, data: items });
});

router.post("/", ...requireHost, upload.single('image'), async (req, res) => {
  try {
    const { title, description, difficulty, end, files } = req.body;
    
    // Handle image upload
    let imagePath = null;
    if (req.file) {
      imagePath = `/uploads/images/${req.file.filename}`;
    }
    
    const created = await Challenge.create({ 
      createdBy: req.user._id,
      title, 
      description, 
      difficulty, 
      end, 
      files,
      image: imagePath
    });
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
});

// DELETE a challenge by ID
router.delete("/:id", ...requireHost, async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Challenge.findOneAndDelete({
      _id: id,
      createdBy: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, error: "Challenge not found" });
    }
    return res.json({ success: true, data: deleted, message: "Challenge deleted" });
  } catch (e) {
    return res.status(500).json({ success: false, error: e.message });
  }
});

// UPDATE a challenge by ID
router.put("/:id", ...requireHost, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, difficulty, end, files } = req.body;
    const updated = await Challenge.findOneAndUpdate(
      { _id: id, createdBy: req.user._id },
      { $set: {
        title,
        description,
        difficulty,
        end,
        files,
      } },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, error: "Challenge not found or not owned by this host" });
    }
    return res.json({ success: true, data: updated });
  } catch (e) {
    return res.status(400).json({ success: false, error: e.message });
  }
});

// Reassign deadlines starting this week, 2-week gap between each
router.patch("/reassign-deadlines", ...requireHost, async (req, res) => {
  try {
    const challenges = await Challenge.find({ createdBy: req.user._id }).sort({ createdAt: 1 });
    // Start of current week (Monday 00:00)
    const now = new Date();
    const day = now.getDay(); // 0 (Sun) - 6 (Sat)
    const diffToMonday = (day + 6) % 7; // days since Monday
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(startOfWeek.getDate() - diffToMonday);

    const twoWeeksMs = 14 * 24 * 60 * 60 * 1000;

    const updates = await Promise.all(
      challenges.map(async (c, index) => {
        const end = new Date(startOfWeek.getTime() + (index + 1) * twoWeeksMs);
        c.end = end;
        return c.save();
      })
    );

    return res.json({ success: true, count: updates.length, data: updates });
  } catch (e) {
    return res.status(500).json({ success: false, error: e.message });
  }
});

export default router;



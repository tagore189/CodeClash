import express from "express";
import Challenge from "../models/Challenge.js";

const router = express.Router();

router.get("/", async (_req, res) => {
  const items = await Challenge.find().sort({ createdAt: -1 });
  res.json({ success: true, count: items.length, data: items });
});

router.post("/", async (req, res) => {
  try {
    const { title, description, difficulty, end, files } = req.body;
    const created = await Challenge.create({ title, description, difficulty, end, files });
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
});

export default router;



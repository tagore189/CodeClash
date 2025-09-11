import express from "express";

const router = express.Router();

// Example: static leaderboard
router.get("/", (req, res) => {
  res.json([
    { username: "Alice", score: 120 },
    { username: "Bob", score: 95 },
    { username: "Charlie", score: 80 },
  ]);
});

export default router;

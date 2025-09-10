import express from "express";

const router = express.Router();

// Example: add a score
router.post("/", (req, res) => {
  const { username, score } = req.body;
  if (!username || !score) {
    return res.status(400).json({ message: "Username and score are required" });
  }
  res.json({ message: "Score added", username, score });
});

export default router;

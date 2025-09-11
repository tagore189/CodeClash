import express from "express";

const router = express.Router();

// Example: handle a code submission
router.post("/", (req, res) => {
  const { user, code } = req.body;
  if (!user || !code) {
    return res.status(400).json({ message: "User and code are required" });
  }
  res.json({ message: "Submission received", user, code });
});

export default router;

// routes/authRoutes.js
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

import Host from "../models/Host.js";
import Participant from "../models/Participant.js";

dotenv.config();

const router = express.Router();

// Utility function to generate JWT token
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: "1d" });
};

// Signup Route
router.post("/signup", async (req, res) => {
  const { email, password, userType } = req.body;

  if (!email || !password || !userType) {
    return res.status(400).json({ message: "All fields required" });
  }

  try {
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    if (userType === "host") {
      // Check if email already exists in participants
      const existsInParticipant = await Participant.findOne({ email });
      if (existsInParticipant) {
        return res.status(400).json({
          message:
            "This email is already registered as a participant. Please use a different email.",
        });
      }

      // Check if already registered as host (optional but good)
      const existsInHost = await Host.findOne({ email });
      if (existsInHost) {
        return res.status(400).json({ message: "Email already registered." });
      }

      // Create new host
      const newHost = new Host({ email, password: hashedPassword });
      await newHost.save();

      const token = generateToken(newHost._id, "host");
      return res.status(201).json({ token, redirect: "/host" });
    } else if (userType === "participant") {
      // Check if email already exists in hosts
      const existsInHost = await Host.findOne({ email });
      if (existsInHost) {
        return res.status(400).json({
          message:
            "This email is already registered as a host. Please use a different email.",
        });
      }

      // Check if already registered as participant
      const existsInParticipant = await Participant.findOne({ email });
      if (existsInParticipant) {
        return res.status(400).json({ message: "Email already registered." });
      }

      // Create new participant
      const newParticipant = new Participant({ email, password: hashedPassword });
      await newParticipant.save();

      const token = generateToken(newParticipant._id, "participant");
      return res.status(201).json({ token, redirect: "/prompt" });
    } else {
      return res.status(400).json({ message: "Invalid user type." });
    }
  } catch (error) {
    console.error("Signup error:", error);
    return res.status(500).json({ message: "Server error during signup." });
  }
});

// Login Route
router.post("/login", async (req, res) => {
  const { email, password, userType } = req.body;

  if (!email || !password || !userType) {
    return res.status(400).json({ message: "All fields required" });
  }

  try {
    let user = null;
    if (userType === "host") {
      user = await Host.findOne({ email });
      if (!user)
        return res.status(400).json({
          message: "No host account found with this email. Please signup first.",
        });
    } else if (userType === "participant") {
      user = await Participant.findOne({ email });
      if (!user)
        return res.status(400).json({
          message:
            "No participant account found with this email. Please signup first.",
        });
    } else {
      return res.status(400).json({ message: "Invalid user type." });
    }

    // Compare hashed password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials." });
    }

    // Generate token & respond with redirect URL based on role
    const token = generateToken(user._id, userType);
    const redirectUrl = userType === "host" ? "/host" : "/prompt";

    return res.status(200).json({ token, redirect: redirectUrl });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Server error during login." });
  }
});

export default router;

// routes/authRoutes.js
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import User from "../models/User.js";

dotenv.config();
const router = express.Router();

// Utility function to generate JWT token
const generateToken = (id, role) => {
  const secret = process.env.JWT_SECRET || "dev_secret_change_me";
  return jwt.sign({ id, role }, secret, { expiresIn: "1d" });
};

// ==========================
// Signup Route
// ==========================
router.post("/signup", async (req, res) => {
  const { email, password, userType } = req.body;

  if (!email || !password || !userType) {
    return res.status(400).json({ message: "All fields required" });
  }

  try {
    // Check if email already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email already registered." });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create new user with role
    const newUser = new User({
      email,
      password: hashedPassword,
      role: userType, // "host" or "participant"
    });
    await newUser.save();

    const token = generateToken(newUser._id, newUser.role);
    const redirectUrl = newUser.role === "host" ? "/host" : "/prompt";

    return res.status(201).json({ token, redirect: redirectUrl });
  } catch (error) {
    console.error("Signup error:", error);
    return res.status(500).json({ message: "Server error during signup." });
  }
});

// ==========================
// Login Route
// ==========================
router.post("/login", async (req, res) => {
  const { email, password, userType } = req.body;

  if (!email || !password || !userType) {
    return res.status(400).json({ message: "All fields required" });
  }

  try {
    // Find user with matching email + role
    const user = await User.findOne({ email, role: userType });
    if (!user) {
      return res.status(400).json({
        message: `No ${userType} account found with this email. Please signup first.`,
      });
    }

    // Compare hashed password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials." });
    }

    // Generate token & redirect
    const token = generateToken(user._id, user.role);
    const redirectUrl = user.role === "host" ? "/host" : "/prompt";

    return res.status(200).json({ token, redirect: redirectUrl });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Server error during login." });
  }
});

export default router;

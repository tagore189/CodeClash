// routes/authRoutes.js
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import User from "../models/User.js";
import { generateGoogleAuthUrl, verifyGoogleToken } from "../config/googleOAuth.js";
import { verifyToken } from "../middleware/authMiddleware.js";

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

// ==========================
// Google OAuth Routes
// ==========================

// Get Google OAuth URL
router.get("/google", (req, res) => {
  const { userType } = req.query;
  
  if (!userType || !["host", "participant"].includes(userType)) {
    return res.status(400).json({ 
      message: "userType is required and must be 'host' or 'participant'" 
    });
  }

  try {
    const authUrl = generateGoogleAuthUrl(userType);
    res.json({ authUrl });
  } catch (error) {
    console.error("Google auth URL generation error:", error);
    res.status(500).json({ message: "Failed to generate Google auth URL" });
  }
});

// Handle Google OAuth callback
router.post("/google/callback", async (req, res) => {
  const { code, userType } = req.body;

  if (!code || !userType) {
    return res.status(400).json({ 
      message: "Authorization code and userType are required" 
    });
  }

  try {
    // Verify Google token and get user info
    const googleUser = await verifyGoogleToken(code);
    
    if (!googleUser.emailVerified) {
      return res.status(400).json({ 
        message: "Google email not verified" 
      });
    }

    // Check if user already exists
    let user = await User.findOne({ 
      $or: [
        { email: googleUser.email },
        { googleId: googleUser.googleId }
      ]
    });

    if (user) {
      // If user exists but doesn't have Google ID, update it
      if (!user.googleId) {
        user.googleId = googleUser.googleId;
        user.authProvider = "google";
        user.profile.fullName = googleUser.name;
        user.profile.avatar = googleUser.picture;
        await user.save();
      }
      
      // Check if user role matches the requested userType
      if (user.role !== userType) {
        return res.status(400).json({ 
          message: `Account exists as ${user.role}, but you're trying to login as ${userType}` 
        });
      }
    } else {
      // Create new user
      user = new User({
        email: googleUser.email,
        googleId: googleUser.googleId,
        authProvider: "google",
        role: userType,
        profile: {
          fullName: googleUser.name,
          avatar: googleUser.picture
        }
      });
      await user.save();
    }

    // Generate token and redirect
    const token = generateToken(user._id, user.role);
    const redirectUrl = user.role === "host" ? "/host" : "/prompt";

    return res.status(200).json({ 
      token, 
      redirect: redirectUrl,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        profile: user.profile
      }
    });

  } catch (error) {
    console.error("Google OAuth callback error:", error);
    return res.status(500).json({ 
      message: "Google authentication failed" 
    });
  }
});

// ==========================
// Test/Profile Route
// ==========================

// Get current user profile (protected route)
router.get("/profile", verifyToken, (req, res) => {
  res.json({
    message: "Profile retrieved successfully",
    user: req.user
  });
});

export default router;

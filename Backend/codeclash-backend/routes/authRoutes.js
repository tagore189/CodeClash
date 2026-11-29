// routes/authRoutes.js
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import {
  generateGoogleAuthUrl,
  isGoogleOAuthConfigured,
  verifyGoogleToken,
} from "../config/googleOAuth.js";
import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Utility function to generate JWT token
const generateToken = (id, role) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET must be configured before issuing tokens");
  }
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: "1d" });
};

export async function findOrCreateGoogleUser(UserModel, googleUser) {
  let user = await UserModel.findOne({
    $or: [
      { email: googleUser.email },
      { googleId: googleUser.googleId },
    ],
  });

  if (user) {
    if (!user.googleId) {
      user.googleId = googleUser.googleId;
      user.authProvider = "google";
      user.profile.fullName = googleUser.name;
      user.profile.avatar = googleUser.picture;
      await user.save();
    }
    return user;
  }

  user = new UserModel({
    email: googleUser.email,
    googleId: googleUser.googleId,
    authProvider: "google",
    role: "participant",
    profile: {
      fullName: googleUser.name,
      avatar: googleUser.picture,
    },
  });
  await user.save();
  return user;
}

// ==========================
// Signup Route
// ==========================
router.post("/signup", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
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

    // Public signup cannot provision privileged roles.
    const newUser = new User({
      email,
      password: hashedPassword,
      role: "participant",
    });
    await newUser.save();

    const token = generateToken(newUser._id, newUser.role);

    return res.status(201).json({ token, redirect: "/prompt", role: newUser.role });
  } catch (error) {
    console.error("Signup error:", error);
    return res.status(500).json({ message: "Server error during signup." });
  }
});

// ==========================
// Login Route
// ==========================
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "All fields required" });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({
        message: "No account found with this email. Please signup first.",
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

    return res.status(200).json({ token, redirect: redirectUrl, role: user.role });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Server error during login." });
  }
});

// ==========================
// Google OAuth Routes
// ==========================

// Get Google OAuth URL
router.get("/google", (_req, res) => {
  if (!isGoogleOAuthConfigured()) {
    return res.status(503).json({ message: "Google OAuth is not configured" });
  }

  try {
    const authUrl = generateGoogleAuthUrl();
    res.json({ authUrl });
  } catch (error) {
    console.error("Google auth URL generation error:", error);
    res.status(500).json({ message: "Failed to generate Google auth URL" });
  }
});

// Handle Google OAuth callback
router.post("/google/callback", async (req, res) => {
  const { code } = req.body;

  if (!code) {
    return res.status(400).json({ message: "Authorization code is required" });
  }
  if (!isGoogleOAuthConfigured()) {
    return res.status(503).json({ message: "Google OAuth is not configured" });
  }

  try {
    // Verify Google token and get user info
    const googleUser = await verifyGoogleToken(code);
    
    if (!googleUser.emailVerified) {
      return res.status(400).json({ 
        message: "Google email not verified" 
      });
    }

    const user = await findOrCreateGoogleUser(User, googleUser);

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

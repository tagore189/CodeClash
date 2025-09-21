const express = require("express");
const Profile = require("../models/Profile");
const User = require("../models/User");

const router = express.Router();

// Middleware to verify JWT token
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: "Access token required" });
  }

  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret_change_me');
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ error: "Invalid token" });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(403).json({ error: "Invalid token" });
  }
};

// Create or update profile
router.post("/", authenticateToken, async (req, res) => {
  try {
    const { username, bio, privateAccount, avatar, socialLinks, skills, location, website } = req.body;

    if (!username) {
      return res.status(400).json({ error: "Username is required" });
    }

    // Check if profile already exists for this user
    let profile = await Profile.findOne({ userId: req.user._id });
    
    if (profile) {
      // Update existing profile
      profile.username = username;
      profile.bio = bio;
      profile.privateAccount = privateAccount;
      profile.avatar = avatar;
      profile.socialLinks = socialLinks || {};
      profile.skills = skills || [];
      profile.location = location;
      profile.website = website;
      await profile.save();
    } else {
      // Create new profile
      profile = new Profile({
        userId: req.user._id,
        username,
        bio,
        privateAccount,
        avatar,
        socialLinks: socialLinks || {},
        skills: skills || [],
        location,
        website
      });
      await profile.save();
    }

    res.status(201).json(profile);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Get current user's profile
router.get("/me", authenticateToken, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.user._id });
    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }
    res.json(profile);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Get profile by user ID
router.get("/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const profile = await Profile.findOne({ userId }).populate('userId', 'email');
    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }
    res.json(profile);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Get all profiles (public profiles only)
router.get("/", async (req, res) => {
  try {
    const profiles = await Profile.find({ privateAccount: false })
      .populate('userId', 'email')
      .sort({ createdAt: -1 });
    res.json(profiles);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

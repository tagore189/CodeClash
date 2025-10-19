import express from "express";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import Profile from "../models/Profile.js";
import User from "../models/User.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Configure Multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../../uploads'));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  }
});

// Middleware to verify JWT token
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: "Access token required" });
  }

  try {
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

// Upload profile picture
router.post("/upload-profile-pic", authenticateToken, upload.single('profilePic'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;

    // Update or create profile with new avatar
    let profile = await Profile.findOne({ userId: req.user._id });
    if (profile) {
      profile.avatar = fileUrl;
      await profile.save();
    } else {
      profile = new Profile({
        userId: req.user._id,
        avatar: fileUrl,
        username: req.user.email.split('@')[0] // Default username
      });
      await profile.save();
    }

    res.json({ message: "Profile picture uploaded successfully", avatar: fileUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

export default router;

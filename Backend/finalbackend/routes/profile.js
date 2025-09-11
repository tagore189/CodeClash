const express = require("express");
const bcrypt = require("bcryptjs");

module.exports = (Profile) => {
  const router = express.Router();

  // Submit profile
  router.post("/", async (req, res) => {
    try {
      const { username, bio, email, password, privateAccount, avatar } = req.body;

      if (!username || !email || !password) {
        return res.status(400).json({ error: "Username, email, and password are required" });
      }

      // Check if profile already exists (by email)
      let profile = await Profile.findOne({ email });
      if (profile) {
        return res.json(profile); // return existing profile
      }

      profile = new Profile({ username, bio, email, password, privateAccount, avatar });
      await profile.save();
      res.status(201).json(profile);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Get profile by email (to show submitted profile)
  router.get("/", async (req, res) => {
    try {
      const { email } = req.query;
      if (!email) return res.status(400).json({ error: "Email is required" });

      const profile = await Profile.findOne({ email }).select("-password");
      if (!profile) return res.status(404).json({ error: "Profile not found" });

      res.json(profile);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  return router;
};

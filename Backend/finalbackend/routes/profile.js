// routes/profile.js
const express = require('express');
const router = express.Router();
const Profile = require('../models/Profile');

// Create profile
router.post('/', async (req, res) => {
    try {
        const { name, email, bio } = req.body;

        if (!name || !email) {
            return res.status(400).json({ error: 'Name and email are required' });
        }

        const profile = new Profile({ name, email, bio });
        await profile.save();
        res.status(201).json(profile);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get all profiles
router.get('/', async (req, res) => {
    try {
        const profiles = await Profile.find();
        res.json(profiles);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;

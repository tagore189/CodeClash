const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Contest = require('../models/contest');
const Participant = require('../models/participant');

// Fetch all participants by contestId
router.get('/participants/:contestId', async (req, res) => {
    const participants = await Participant.find({ contestId: req.params.contestId }).populate('userId');
    res.json(participants);
});

// Get user by ID
router.get('/user/:userId', async (req, res) => {
    const user = await User.findById(req.params.userId);
    res.json(user);
});

// Delete user by ID
router.delete('/user/:userId', async (req, res) => {
    await User.findByIdAndDelete(req.params.userId);
    res.json({ message: 'User deleted' });
});

// Add contest
router.post('/contest', async (req, res) => {
    const contest = new Contest(req.body);
    await contest.save();
    res.json({ message: 'Contest created', contest });
});

module.exports = router;

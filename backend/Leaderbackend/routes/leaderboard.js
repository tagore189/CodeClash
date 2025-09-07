const express = require('express');
const router = express.Router();
const leaderboardController = require('../controllers/leaderboardController');

// Get overall leaderboard with optional level filter
router.get('/', leaderboardController.getOverallLeaderboard);

// Get contest-specific leaderboard
router.get('/contest/:contestId', leaderboardController.getContestLeaderboard);

module.exports = router;
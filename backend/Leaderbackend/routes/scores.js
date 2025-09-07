const express = require('express');
const router = express.Router();
const scoreController = require('../controllers/scoreController');

// Evaluate a submission
router.post('/evaluate/:submissionId', scoreController.evaluateSubmission);

// Get user statistics
router.get('/user-stats/:userId', scoreController.getUserStats);

module.exports = router;
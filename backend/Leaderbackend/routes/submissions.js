const express = require('express');
const router = express.Router();
const submissionController = require('../controllers/submissionController');

// Get all submissions with optional filters
router.get('/', submissionController.getSubmissions);

// Create a new submission
router.post('/', submissionController.createSubmission);

// Get submission by ID
router.get('/:id', submissionController.getSubmission);

module.exports = router;
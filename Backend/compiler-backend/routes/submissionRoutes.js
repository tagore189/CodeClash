const express = require("express");
const {
  createSubmission,
  getSubmissionsByProject,
} = require("../controllers/submissionController");

const router = express.Router();

// Create a new submission
router.post("/", createSubmission);

// Get all submissions for a specific project
router.get("/:projectId", getSubmissionsByProject);

module.exports = router;

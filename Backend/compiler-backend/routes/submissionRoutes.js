const express = require("express");
const { createSubmission, getSubmissionsByProject } = require("../controllers/submissionController");

const router = express.Router();

router.post("/", createSubmission);
router.get("/:projectId", getSubmissionsByProject);

module.exports = router;

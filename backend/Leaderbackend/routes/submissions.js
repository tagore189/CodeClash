import express from "express";
import * as submissionController from "../controllers/submissionController.js";

const router = express.Router();

// GET /api/submissions
router.get("/", submissionController.getSubmissions);

// POST /api/submissions
// Expect body: { userId, contestId, htmlCode, cssCode, jsCode }
router.post("/", submissionController.createSubmission);

// GET /api/submissions/:id
router.get("/:id", submissionController.getSubmission);

export default router;

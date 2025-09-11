import express from "express";
import { createSubmission, getSubmissionsByProject } from "../controllers/submissionController.js";

const router = express.Router();

router.post("/", createSubmission);
router.get("/:projectId", getSubmissionsByProject);

export default router;

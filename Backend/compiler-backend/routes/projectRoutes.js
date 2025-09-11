import express from "express";
import { createProject, getProjects, getCurrentProject } from "../controllers/projectController.js";

const router = express.Router();

router.post("/", createProject);
router.get("/", getProjects);
router.get("/current", getCurrentProject);

export default router;

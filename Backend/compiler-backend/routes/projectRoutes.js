const express = require("express");
const {
  createProject,
  getProjects,
  getCurrentProject,
} = require("../controllers/projectController");

const router = express.Router();

// Create new project
router.post("/", createProject);

// Get all projects
router.get("/", getProjects);

// Get current (latest) project
router.get("/current", getCurrentProject);

module.exports = router;   // <-- only the router is exported

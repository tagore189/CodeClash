const express = require("express");
const { createProject, getProjects, getCurrentProject } = require("../controllers/projectController");

const router = express.Router();

router.post("/", createProject);
router.get("/", getProjects);
router.get("/current", getCurrentProject);

module.exports = router;

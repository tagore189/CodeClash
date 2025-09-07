const Project = require('../models/Project');

// Create new project
const createProject = async (req, res) => {
  try {
    const project = new Project(req.body);
    await project.save();
    res.status(201).json(project);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get all projects
const getProjects = async (req, res) => {
  try {
    const projects = await Project.find();
    res.json(projects);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 🔹 Get current (latest) project OR auto-create one
const getCurrentProject = async (req, res) => {
  try {
    let project = await Project.findOne().sort({ createdAt: -1 });

    if (!project) {
      // auto-create a default project
      project = new Project({
        name: "Default Project",
        description: "Auto-created because none existed"
      });
      await project.save();
      console.log("✅ Auto-created default project");
    }

    res.json(project);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createProject,
  getProjects,
  getCurrentProject,
};

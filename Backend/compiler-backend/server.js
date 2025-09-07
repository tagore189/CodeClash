const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./config/db");
const projectRoutes = require("./routes/projectRoutes");
const submissionRoutes = require("./routes/submissionRoutes");
const Project = require("./models/Project"); // ⬅ Import Project model
dotenv.config();
const app = express();
// Middleware
app.use(cors());
app.use(express.json());
// Routes
app.use("/api/submit", submissionRoutes);
app.use("/api/projects", projectRoutes);
// Connect to MongoDB and auto-create default project
connectDB().then(async () => {
  try {
    const projectCount = await Project.countDocuments();
    if (projectCount === 0) {
      const defaultProject = new Project({
        name: "Default Project",
        description: "Auto-created default project",
      });
      await defaultProject.save();
      console.log("✅ Default project created");
    } else {
      console.log("✅ Project(s) already exist, skipping auto-create");
    }
  } catch (err) {
    console.error("❌ Error ensuring default project:", err.message);
  }
});
app.get("/", (req, res) => {
  res.send("Backend is running");
});
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));

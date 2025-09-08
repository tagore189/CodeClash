// compiler-backend/server.js
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./config/db");
const projectRoutes = require("./routes/projectRoutes");
const submissionRoutes = require("./routes/submissionRoutes");
const Project = require("./models/Project");

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/submit", submissionRoutes);
app.use("/api/projects", projectRoutes);

// Root route
app.get("/", (req, res) => {
  res.json({
    status: "🚀 Compiler backend is running",
    endpoints: {
      projects: "/api/projects",
      submit: "/api/submit",
    },
    timestamp: new Date().toISOString(),
  });
});

// Connect to MongoDB and auto-create default project
connectDB()
  .then(async () => {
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
  })
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  });

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`🚀 Compiler backend running at http://localhost:${PORT}`);
});

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 Shutting down Compiler backend...");
  process.exit(0);
});

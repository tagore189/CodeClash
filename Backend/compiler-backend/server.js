const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./config/db");
const projectRoutes = require("./routes/projectRoutes");
const submissionRoutes = require("./routes/submissionRoutes");
const Project = require("./models/Project");

dotenv.config();
connectDB();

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

// Ensure default project exists
(async () => {
  try {
    const count = await Project.countDocuments();
    if (count === 0) {
      await new Project({ name: "Default Project", description: "Auto-created default project" }).save();
      console.log("✅ Default project created");
    }
  } catch (err) {
    console.error("❌ Error ensuring default project:", err.message);
  }
})();

const PORT = process.env.PORT || 5005;
app.listen(PORT, () => console.log(`🚀 Compiler backend running at http://localhost:${PORT}`));

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\n🛑 Shutting down Compiler backend...");
  process.exit(0);
});

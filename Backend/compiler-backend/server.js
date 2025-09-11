import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import projectRoutes from "./routes/projectRoutes.js";
import submissionRoutes from "./routes/submissionRoutes.js";
import Project from "./models/Project.js";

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

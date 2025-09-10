// Leaderbackend/server.js
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";

import leaderboardRoutes from "./routes/leaderboard.js";
import scoresRoutes from "./routes/scores.js";
import submissionsRoutes from "./routes/submissions.js";

dotenv.config();
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Database connection
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/leaderboard";

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("✅ MongoDB connected successfully");
    
    // Start server
    const PORT = process.env.PORT || 5002;
    app.listen(PORT, () => {
      console.log(`🚀 Leaderbackend running at http://localhost:${PORT}`);
      console.log(`📊 Leaderboard API: http://localhost:${PORT}/api/leaderboard`);
    });
  })
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  });

// Routes
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/scores", scoresRoutes);
app.use("/api/submissions", submissionsRoutes);

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 Shutting down Leaderbackend...");
  await mongoose.connection.close();
  process.exit(0);
});

// backend/server.js
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import challengeRoutes from "./routes/challengeRoutes.js";

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Root route
app.get("/", (req, res) => {
  res.json({
    status: "🚀 Backend API is running",
    endpoints: {
      getChallenges: "/api/challenges",
      addChallenge: "POST /api/challenges",
    },
    timestamp: new Date().toISOString(),
  });
});

// Routes
app.use("/api/challenges", challengeRoutes);

// Database connection
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/challenges";

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  });

// Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Backend server running at http://localhost:${PORT}`);
});

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 Backend shutting down...");
  await mongoose.disconnect();
  process.exit(0);
});

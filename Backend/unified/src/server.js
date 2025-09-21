import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";

import challengesRouter from "./routes/challenges.js";
import submissionsRouter from "./routes/submissions.js";
import leaderboardRouter from "./routes/leaderboard.js";
import authRouter from "./routes/auth.js";
import User from "./models/User.js";

// Import profile and contact models and routes
import Profile from "./models/Profile.js";
import Contact from "./models/Contact.js";
import profileRouter from "./routes/profile.js";
import contactRouter from "./routes/contact.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/codeclash";
const PORT = process.env.PORT || 5000;

mongoose
  .connect(MONGO_URI)
  .then(async () => {
    console.log("✅ MongoDB connected (unified)");
    try {
      await User.syncIndexes();
      console.log("🔧 User indexes synced");
    } catch (e) {
      console.error("Index sync error:", e.message);
    }
    app.listen(PORT, () => console.log(`🚀 Unified backend at http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error("❌ MongoDB error:", err.message);
    process.exit(1);
  });

app.get("/", (req, res) => {
  res.json({ 
    status: "ok", 
    services: ["auth", "challenges", "submissions", "leaderboard", "profile", "contact"], 
    database: "codeclash",
    ts: new Date() 
  });
});

app.use("/api/challenges", challengesRouter);
app.use("/api/submissions", submissionsRouter);
app.use("/api/leaderboard", leaderboardRouter);
app.use("/api/auth", authRouter);
app.use("/api/profile", profileRouter);
app.use("/api/contact", contactRouter);



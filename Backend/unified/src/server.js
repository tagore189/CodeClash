import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { createServer } from "http";
import { Server } from "socket.io";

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

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// Serve static files from uploads directory
const uploadsPath = path.join(__dirname, '../uploads');
console.log('📁 Static files path:', uploadsPath);
app.use('/uploads', express.static(uploadsPath));

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/codeclash";
const PORT = process.env.PORT || 5000;

// WebSocket connection handling
io.on('connection', (socket) => {
  console.log('🔌 Client connected:', socket.id);

  // Join challenge room for real-time updates
  socket.on('join-challenge', (challengeId) => {
    socket.join(`challenge-${challengeId}`);
    console.log(`👥 Socket ${socket.id} joined challenge ${challengeId}`);
  });

  // Handle real-time code updates
  socket.on('code-update', (data) => {
    const { challengeId, userId, username, htmlCode, cssCode, jsCode, level } = data;
    
    // Broadcast to all hosts monitoring this challenge
    socket.to(`challenge-${challengeId}`).emit('participant-code-update', {
      userId,
      username,
      htmlCode,
      cssCode,
      jsCode,
      level,
      timestamp: new Date().toISOString()
    });
    
    console.log(`📝 Code update from ${username} in challenge ${challengeId}`);
  });

  // Handle preview updates
  socket.on('preview-update', (data) => {
    const { challengeId, userId, username, previewHtml } = data;
    
    // Broadcast preview to hosts
    socket.to(`challenge-${challengeId}`).emit('participant-preview-update', {
      userId,
      username,
      previewHtml,
      timestamp: new Date().toISOString()
    });
  });

  socket.on('disconnect', () => {
    console.log('🔌 Client disconnected:', socket.id);
  });
});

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
    server.listen(PORT, () => console.log(`🚀 Unified backend with WebSocket at http://localhost:${PORT}`));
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



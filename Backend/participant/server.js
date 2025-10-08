import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import challengeRoutes from "./routes/challengeRoutes.js";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

// Serve static files from uploads directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Connect to the same shared DB
mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/codeclash")
  .then(() => console.log("✅ MongoDB Connected (Participant)"))
  .catch(err => console.log("❌ MongoDB Connection Error:", err));

// Health check
app.get("/api/health", (req, res) => res.json({ status: "Participant server running" }));

// Routes
app.use("/api/challenges", challengeRoutes);

const PORT = process.env.PORT || 5003;
app.listen(PORT, () => console.log(`🚀 Participant server running on http://localhost:${PORT}`));

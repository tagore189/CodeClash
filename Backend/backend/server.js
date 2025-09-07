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

// Database connection
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log("MongoDB connected"))
.catch(err => console.error("MongoDB connection error:", err));

// Routes
app.get("/", (req, res) => res.send("API is working 🚀"));
app.use("/api/challenges", challengeRoutes);

// Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

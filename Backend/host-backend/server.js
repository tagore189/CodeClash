import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import challengeRoutes from "./routes/challengeRoutes.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Connect to the shared DB
mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/codeclash")
  .then(() => console.log("✅ MongoDB Connected (Host)"))
  .catch(err => console.log("❌ MongoDB Connection Error:", err));

// Routes
app.use("/challenges", challengeRoutes);

// Root info
app.get("/", (req, res) => {
  res.json({
    status: "Host server running",
    endpoints: {
      getChallenges: "/challenges",
      addChallenge: "/challenges"
    },
    timestamp: new Date().toISOString()
  });
});

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => console.log(`🚀 Host server running on http://localhost:${PORT}`));

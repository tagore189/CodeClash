import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import challengeRoutes from "./routes/challengeRoutes.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB connection with simpler error handling
mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/challenges")
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log("MongoDB Connection Error:", err));

// Enhanced root route with server info
app.get("/", (req, res) => {
  res.json({
    status: "Server is running",
    availableEndpoints: {
      getChallenges: "GET /challenges",
      addChallenge: "POST /challenges"
    },
    timestamp: new Date().toISOString()
  });
});

// Mount routes
app.use("/challenges", challengeRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Test endpoints:`);
  console.log(`- GET all challenges: http://localhost:${PORT}/challenges`);
  console.log(`- POST new challenge: http://localhost:${PORT}/challenges`);
});
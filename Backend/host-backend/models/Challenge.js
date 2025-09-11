// models/Challenge.js
import mongoose from "mongoose";

const challengeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ["Easy", "Medium", "Hard"],
      default: "Easy",
    },
    end: { type: Date, required: true },
  },
  { timestamps: true }
);

export default mongoose.model("Challenge", challengeSchema);

import mongoose from "mongoose";

const challengeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, default: "" },
    difficulty: { type: String, enum: ["Beginner", "Intermediate", "Advanced", "Easy", "Medium", "Hard"], default: "Beginner" },
    end: { type: Date },
    image: { type: String, default: null }, // Store image URL/path
    files: [
      {
        filename: String,
        content: String,
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model("Challenge", challengeSchema);



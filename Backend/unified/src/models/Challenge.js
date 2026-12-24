import mongoose from "mongoose";

const challengeSchema = new mongoose.Schema(
  {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    difficulty: { type: String, enum: ["Beginner", "Intermediate", "Advanced", "Easy", "Medium", "Hard"], default: "Beginner" },
    end: { type: Date },
    revealAt: Date,
    image: { type: String, default: null }, // Store image URL/path
    imageAssetId: { type: String, default: null },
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



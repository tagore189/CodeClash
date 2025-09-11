import mongoose from "mongoose";

const submissionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    username: { type: String },
    contest: { type: mongoose.Schema.Types.ObjectId, ref: "Challenge" },
    htmlCode: String,
    cssCode: String,
    jsCode: String,
    level: { type: String, default: "Beginner" },
    score: { type: Number, default: null },
    evaluated: { type: Boolean, default: false },
    submittedAt: { type: Date, default: Date.now },
    startedAt: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.model("Submission", submissionSchema);



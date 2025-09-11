import mongoose from "mongoose";

const projectSchema = new mongoose.Schema({
  name: { type: String, required: true },
  level: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Easy" },
  duration: { type: Number, default: 900 }, // seconds
  description: String,
}, { timestamps: true });

export default mongoose.model("Project", projectSchema);

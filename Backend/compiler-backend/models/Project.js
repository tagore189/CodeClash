const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema({
  name: { type: String, required: true },
  level: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Easy" },
  duration: { type: Number, default: 900 }, // in seconds
  description: String,
}, { timestamps: true });

module.exports = mongoose.model("Project", projectSchema);

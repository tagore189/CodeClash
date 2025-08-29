const mongoose = require('mongoose');

const challengeSchema = new mongoose.Schema({
  title: { type: String, required: true },
  prompt: { type: String, required: true },
  description: { type: String, required: true },
  difficulty: { type: String, required: true },
  endTime: { type: Date, required: true } // ✅ Ensure this is stored as Date
}, { timestamps: true });

module.exports = mongoose.model('Challenge', challengeSchema);
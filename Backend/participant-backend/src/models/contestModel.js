const mongoose = require('mongoose');

const contestSchema = new mongoose.Schema({
  name: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  challenges: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Challenge' }],
  status: { type: String, enum: ['upcoming', 'active', 'ended'], default: 'upcoming' }
});

module.exports = mongoose.model('Contest', contestSchema);

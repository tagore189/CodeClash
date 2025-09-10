const mongoose = require('mongoose');

const participantSchema = new mongoose.Schema({
    contestId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contest', required: true },
    name: { type: String, required: true },
    email: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('Participant', participantSchema);

const Contest = require('../models/contestModel');
const Challenge = require('../models/challengeModel');

// Create contest
exports.createContest = async (req, res) => {
  try {
    const { name, startDate, endDate, challengeIds } = req.body;

    if (!challengeIds || challengeIds.length === 0) {
      return res.status(400).json({ error: 'Challenges are required for a contest' });
    }

    const contest = await Contest.create({
      name,
      startDate,
      endDate,
      challenges: challengeIds
    });

    res.status(201).json(contest);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Get all contests
exports.getContests = async (req, res) => {
  try {
    const contests = await Contest.find().populate('challenges');
    res.json(contests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get active contests
exports.getActiveContests = async (req, res) => {
  try {
    const now = new Date();
    const contests = await Contest.find({
      startDate: { $lte: now },
      endDate: { $gte: now },
      status: 'active'
    }).populate('challenges');
    res.json(contests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

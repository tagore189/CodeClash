import Leaderboard from '../models/Leaderboard.js';
import Contest from '../models/Contest.js';
import User from '../models/User.js';

// Get overall leaderboard
export const getOverallLeaderboard = async (req, res) => {
  try {
    const { level } = req.query;
    
    let filter = {};
    if (level && level !== 'All Levels') {
      filter.level = level;
    }
    
    const leaderboards = await Leaderboard.find(filter)
      .populate('contest', 'title theme')
      .populate({
        path: 'rankings.user',
        select: 'username'
      })
      .populate({
        path: 'rankings.submission',
        select: 'score submittedAt'
      })
      .sort({ lastUpdated: -1 });
    
    res.json(leaderboards);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get contest-specific leaderboard
export const getContestLeaderboard = async (req, res) => {
  try {
    const { contestId } = req.params;
    
    const leaderboard = await Leaderboard.findOne({ contest: contestId })
      .populate('contest', 'title theme level')
      .populate({
        path: 'rankings.user',
        select: 'username'
      })
      .populate({
        path: 'rankings.submission',
        select: 'score submittedAt'
      });
    
    if (!leaderboard) {
      return res.status(404).json({ message: 'Leaderboard not found for this contest' });
    }
    
    res.json(leaderboard);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Update leaderboard for a contest
export const updateLeaderboard = async (contestId) => {
  try {
    const submissions = await Submission.find({ contest: contestId, evaluated: true })
      .populate('user', 'username')
      .sort({ score: -1 });
    
    if (submissions.length === 0) {
      return null;
    }
    
    const contest = await Contest.findById(contestId);
    if (!contest) {
      return null;
    }
    
    const rankings = submissions.map((submission, index) => ({
      user: submission.user._id,
      score: submission.score,
      rank: index + 1,
      submission: submission._id
    }));
    
    let leaderboard = await Leaderboard.findOne({ contest: contestId });
    
    if (leaderboard) {
      leaderboard.rankings = rankings;
      leaderboard.lastUpdated = new Date();
    } else {
      leaderboard = new Leaderboard({
        contest: contestId,
        level: contest.level,
        rankings,
        lastUpdated: new Date()
      });
    }
    
    await leaderboard.save();
    return leaderboard;
  } catch (error) {
    console.error('Error updating leaderboard:', error);
    return null;
  }
};
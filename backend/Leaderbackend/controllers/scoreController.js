const Submission = require('../models/Submission');
const { evaluateSubmission } = require('../utils/scoringAlgorithm');
const leaderboardController = require('./leaderboardController');

// Evaluate a submission
exports.evaluateSubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;
    
    const submission = await Submission.findById(submissionId)
      .populate('user', 'username')
      .populate('contest', 'title level');
    
    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }
    
    if (submission.evaluated) {
      return res.status(400).json({ message: 'Submission already evaluated' });
    }
    
    // Evaluate the submission using your algorithm
    const evaluation = evaluateSubmission(submission);
    
    // Update the submission with evaluation results
    submission.score = evaluation.score;
    submission.feedback = evaluation.feedback;
    submission.evaluated = true;
    
    await submission.save();
    
    // Update the leaderboard for this contest
    await leaderboardController.updateLeaderboard(submission.contest._id);
    
    res.json({
      message: 'Submission evaluated successfully',
      submission
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get user statistics
exports.getUserStats = async (req, res) => {
  try {
    const { userId } = req.params;
    
    const submissions = await Submission.find({ user: userId, evaluated: true })
      .populate('contest', 'title level');
    
    const totalSubmissions = submissions.length;
    const averageScore = totalSubmissions > 0 
      ? submissions.reduce((sum, sub) => sum + sub.score, 0) / totalSubmissions 
      : 0;
    
    const levelStats = {
      Beginner: { count: 0, average: 0 },
      Intermediate: { count: 0, average: 0 },
      Advanced: { count: 0, average: 0 }
    };
    
    submissions.forEach(sub => {
      const level = sub.contest.level;
      levelStats[level].count += 1;
      levelStats[level].average += sub.score;
    });
    
    // Calculate averages
    Object.keys(levelStats).forEach(level => {
      if (levelStats[level].count > 0) {
        levelStats[level].average = levelStats[level].average / levelStats[level].count;
      }
    });
    
    res.json({
      totalSubmissions,
      averageScore,
      levelStats
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
const Submission = require('../models/Submission');
const Contest = require('../models/Contest');
const User = require('../models/User');

// Get all submissions with filters
exports.getSubmissions = async (req, res) => {
  try {
    const { level, evaluated, userId, contestId } = req.query;
    
    let filter = {};
    
    if (level && level !== 'All Levels') {
      const contests = await Contest.find({ level });
      filter.contest = { $in: contests.map(c => c._id) };
    }
    
    if (evaluated !== undefined) {
      filter.evaluated = evaluated === 'true';
    }
    
    if (userId) {
      filter.user = userId;
    }
    
    if (contestId) {
      filter.contest = contestId;
    }
    
    const submissions = await Submission.find(filter)
      .populate('user', 'username')
      .populate('contest', 'title level')
      .sort({ submittedAt: -1 });
    
    res.json(submissions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Create a new submission
exports.createSubmission = async (req, res) => {
  try {
    const { userId, contestId, htmlCode, cssCode, jsCode } = req.body;
    
    // Check if user has already submitted for this contest
    const existingSubmission = await Submission.findOne({ 
      user: userId, 
      contest: contestId 
    });
    
    if (existingSubmission) {
      return res.status(400).json({ message: 'You have already submitted for this contest' });
    }
    
    const submission = new Submission({
      user: userId,
      contest: contestId,
      htmlCode,
      cssCode,
      jsCode
    });
    
    await submission.save();
    
    // Add user to contest participants if not already added
    await Contest.findByIdAndUpdate(
      contestId,
      { $addToSet: { participants: userId } }
    );
    
    res.status(201).json({
      message: 'Submission created successfully',
      submission
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get submission by ID
exports.getSubmission = async (req, res) => {
  try {
    const { id } = req.params;
    
    const submission = await Submission.findById(id)
      .populate('user', 'username')
      .populate('contest', 'title level');
    
    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }
    
    res.json(submission);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
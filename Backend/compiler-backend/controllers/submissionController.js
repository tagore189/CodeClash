const Submission = require("../models/Submission");
// Create new submission
exports.createSubmission = async (req, res) => {
  try {
    const { projectId, files, level } = req.body;
    const submission = new Submission({
      projectId,
      files,   // array of { filename, content }
      level,   // optional
    });
    await submission.save();
    res.status(201).json(submission);
  } catch (err) {
    console.error("❌ Error saving submission:", err);
    res.status(500).json({ message: err.message });
  }
};
// Get all submissions for a specific project
exports.getSubmissionsByProject = async (req, res) => {
  try {
    const submissions = await Submission.find({
      projectId: req.params.projectId,
    }).sort({ createdAt: -1 }); // newest first
    res.json(submissions);
  } catch (err) {
    console.error("❌ Error fetching submissions:", err);
    res.status(500).json({ message: err.message });
  }
};

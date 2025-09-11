import Submission from "../models/Submission.js";

// Create new submission
export const createSubmission = async (req, res) => {
  try {
    const { projectId, files, level } = req.body;

    if (!projectId || !files || !Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ message: "projectId and files are required" });
    }

    const submission = new Submission({
      projectId,
      files,
      level: level || "Easy",
    });

    await submission.save();
    res.status(201).json(submission);
  } catch (err) {
    console.error("❌ Error saving submission:", err);
    res.status(500).json({ message: err.message });
  }
};

// Get all submissions by projectId
export const getSubmissionsByProject = async (req, res) => {
  try {
    const { projectId } = req.params;
    if (!projectId) return res.status(400).json({ message: "projectId is required" });

    const submissions = await Submission.find({ projectId }).sort({ createdAt: -1 });
    res.json(submissions);
  } catch (err) {
    console.error("❌ Error fetching submissions:", err);
    res.status(500).json({ message: err.message });
  }
};

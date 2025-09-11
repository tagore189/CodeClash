import Submission from "../models/Submission.js";
import Contest from "../models/Contest.js";

// GET /api/submissions
export const getSubmissions = async (req, res) => {
  try {
    const { level, evaluated, userId, contestId } = req.query;

    const filter = {};
    if (level && level !== "All Levels") {
      const contests = await Contest.find({ level });
      filter.contest = { $in: contests.map((c) => c._id) };
    }
    if (evaluated !== undefined) {
      filter.evaluated = evaluated === "true";
    }
    if (userId) {
      filter.user = userId;
    }
    if (contestId) {
      filter.contest = contestId;
    }

    const submissions = await Submission.find(filter)
      .populate("user", "username")
      .populate("contest", "title level")
      .sort({ submittedAt: -1 });

    res.json(submissions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/submissions
export const createSubmission = async (req, res) => {
  try {
    const { userId, contestId, htmlCode, cssCode, jsCode } = req.body;
    if (!userId || !contestId) {
      return res.status(400).json({ message: "userId and contestId are required" });
    }

    const existing = await Submission.findOne({ user: userId, contest: contestId });
    if (existing) {
      return res.status(400).json({ message: "You have already submitted for this contest" });
    }

    const submission = new Submission({
      user: userId,
      contest: contestId,
      htmlCode: htmlCode || "",
      cssCode: cssCode || "",
      jsCode: jsCode || "",
      submittedAt: new Date(),
    });

    await submission.save();
    await Contest.findByIdAndUpdate(contestId, { $addToSet: { participants: userId } });

    res.status(201).json({ message: "Submission created successfully", submission });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/submissions/:id
export const getSubmission = async (req, res) => {
  try {
    const { id } = req.params;
    const submission = await Submission.findById(id)
      .populate("user", "username")
      .populate("contest", "title level");
    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }
    res.json(submission);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};



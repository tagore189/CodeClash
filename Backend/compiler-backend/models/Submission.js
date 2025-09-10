const mongoose = require("mongoose");

const submissionSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
  files: [
    {
      filename: { type: String, required: true },
      content: { type: String, required: true },
    },
  ],
  level: { type: String, default: "Easy" },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Submission", submissionSchema);

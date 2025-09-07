const mongoose = require("mongoose");

const submissionSchema = new mongoose.Schema({
  projectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    required: true,
  },
  files: [
    {
      filename: String,
      content: String,
    },
  ],
  level: { type: String },
  createdAt: { type: Date, default: Date.now },
});
module.exports = mongoose.model("Submission", submissionSchema);
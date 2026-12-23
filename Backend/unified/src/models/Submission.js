import mongoose from "mongoose";

const submissionSchema = new mongoose.Schema(
  {
    user: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: "User",
      required: true
    },
    username: { 
      type: String,
      required: true
    },
    contest: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: "Challenge",
      required: true
    },
    sourceFiles: {
      type: [new mongoose.Schema({
        filename: { type: String, required: true, maxlength: 128 },
        content: { type: String, maxlength: 100000 },
      }, { _id: false })],
      default: undefined,
    },
    htmlCode: { type: String, default: "" },
    cssCode: { type: String, default: "" },
    jsCode: { type: String, default: "" },
    level: { type: String, default: "Beginner" },
    score: { type: Number, default: null },
    evaluated: { type: Boolean, default: false },
    status: { type: String, enum: ['Draft', 'Submitted'], default: 'Draft' },
    hiddenCount: { type: Number, min: 0, max: 10000 },
    submittedAt: { type: Date, default: null },
    startedAt: { type: Date },
  },
  { timestamps: true }
);

// Create a compound unique index that handles null values properly
// Only create unique constraint for non-null values
submissionSchema.index(
  { user: 1, contest: 1 }, 
  { 
    unique: true, 
    partialFilterExpression: { 
      user: { $exists: true, $type: "objectId" },
      contest: { $exists: true, $type: "objectId" }
    },
    name: "user_contest_unique"
  }
);

export default mongoose.model("Submission", submissionSchema);



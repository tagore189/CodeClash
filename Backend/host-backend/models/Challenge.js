import mongoose from "mongoose";

const challengeSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, "Title is required"],
    trim: true,
    maxlength: [100, "Title cannot exceed 100 characters"]
  },
  description: {
    type: String,
    required: [true, "Description is required"],
    trim: true
  },
  end: {
    type: Number,
    default: () => Date.now() + 7*24*60*60*1000 // Default: 1 week from now
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Add index for better query performance
challengeSchema.index({ createdAt: -1 });

export default mongoose.model("Challenge", challengeSchema);
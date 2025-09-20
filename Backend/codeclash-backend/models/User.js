// models/User.js
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true },
    password: { type: String, required: function() { return !this.googleId; } }, // Only required if not Google auth

    // Role decides if the user is a host or participant
    role: {
      type: String,
      enum: ["host", "participant"],
      required: true,
    },

    // Google OAuth fields
    googleId: { type: String, unique: true, sparse: true }, // sparse allows null values
    authProvider: { 
      type: String, 
      enum: ["local", "google"], 
      default: "local" 
    },

    // Extra profile fields for later use
    profile: {
      username: { type: String },
      fullName: { type: String },
      organization: { type: String },
      bio: { type: String },
      avatar: { type: String }, // For Google profile picture
    },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);

import mongoose from "mongoose";

const profileSchema = new mongoose.Schema(
  {
    userId: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'User', 
      required: true, 
      unique: true 
    },
    username: { type: String, required: true },
    bio: { type: String, maxlength: 2000 },
    privateAccount: { type: Boolean, default: false },
    avatar: { type: String },
    avatarAssetId: { type: String, default: null },
    socialLinks: {
      github: { type: String },
      linkedin: { type: String },
      twitter: { type: String }
    },
    skills: [{ type: String }],
    location: { type: String },
    website: { type: String }
  },
  { timestamps: true }
);

export default mongoose.model("Profile", profileSchema);

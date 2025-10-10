import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
	{
		username: { type: String, unique: true, index: true, sparse: true },
		email: { type: String, unique: true, sparse: true },
		password: { type: String, required: function() { return !this.googleId && !this.githubId; } },
		role: { type: String, enum: ["host", "participant"], default: "participant" },
		googleId: { type: String, unique: true, sparse: true },
		githubId: { type: String, unique: true, sparse: true },
		authProvider: { type: String, enum: ["local", "google", "github"], default: "local" },
		profile: {
			fullName: { type: String },
			organization: { type: String },
			bio: { type: String },
			avatar: { type: String },
		},
	},
	{ timestamps: true }
);

export default mongoose.model("User", userSchema);


import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
	{
		username: { type: String, unique: true, index: true, sparse: true },
		email: { type: String, unique: true, sparse: true },
		password: { type: String },
		role: { type: String, enum: ["host", "participant"], default: "participant" },
		profile: {
			fullName: { type: String },
			organization: { type: String },
			bio: { type: String },
		},
	},
	{ timestamps: true }
);

export default mongoose.model("User", userSchema);


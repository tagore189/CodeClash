import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
	{
		username: { type: String, unique: true, index: true, sparse: true },
		email: { type: String, unique: true, sparse: true },
		password: { type: String, required: function() { return !this.googleId && !this.githubId; } },
		role: { type: String, enum: ["host", "participant"], default: "participant" },
		hostRequestedAt: Date,
        bookmarks: { type: [mongoose.Schema.Types.ObjectId], default: undefined, select: false },
        purgeAt: Date,
        previousStatus: String,
        wasPrivate: Boolean,
        battleRating: Number,
        battleRoom: mongoose.Schema.Types.ObjectId,
		emailVerifiedAt: Date,
		recoveryHash: { type: String, select: false },
		recoveryExpires: { type: Date, select: false },
		disabled: { type: Boolean, default: false },
		isActive: { type: Boolean, default: true },
		status: { type: String, enum: ["active", "disabled", "suspended"], default: "active" },
		tokenVersion: { type: Number, default: 0, min: 0 },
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


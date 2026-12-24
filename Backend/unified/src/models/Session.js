import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
	{
		sessionIdHash: { type: String, required: true, match: /^[a-f\d]{64}$/i },
		user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
		loginMethod: String,
		tokenVersion: Number,
		adminUntil: Date,
        deleteChallengeTarget: String,
        deleteTarget: String,
        deleteUntil: Date,
		adminChallenge: String,
		adminExpires: Date,
		expiresAt: { type: Date, required: true },
		revokedAt: { type: Date, default: null },
	},
	{ timestamps: { createdAt: true, updatedAt: false } },
);

sessionSchema.index(
	{ sessionIdHash: 1 },
	{ unique: true, name: "session_id_hash_unique" },
);
sessionSchema.index(
	{ user: 1, expiresAt: 1 },
	{ name: "session_user_expiry" },
);
sessionSchema.index(
	{ expiresAt: 1 },
	{ expireAfterSeconds: 0, name: "session_expiry_ttl" },
);

export default mongoose.model("Session", sessionSchema);

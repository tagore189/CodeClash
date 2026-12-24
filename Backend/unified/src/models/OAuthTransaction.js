import mongoose from "mongoose";

const oauthTransactionSchema = new mongoose.Schema(
	{
		stateHash: { type: String, required: true, unique: true, index: true },
		provider: { type: String, enum: ["google", "github"], required: true },
		linkUserId: { type: mongoose.Schema.Types.ObjectId },
		browserBindingHash: { type: String, required: true },
		expiresAt: { type: Date, required: true, index: { expires: 0 } },
	},
	{ timestamps: { createdAt: true, updatedAt: false } },
);

export default mongoose.model("OAuthTransaction", oauthTransactionSchema);

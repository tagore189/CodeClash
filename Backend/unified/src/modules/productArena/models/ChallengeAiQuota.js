import mongoose from "mongoose";

const challengeAiQuotaSchema = new mongoose.Schema({
	host: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
	windowStart: { type: Date, required: true, immutable: true },
	count: { type: Number, required: true, min: 0, default: 0 },
	expiresAt: { type: Date, required: true, immutable: true },
}, { timestamps: true, strict: "throw" });

challengeAiQuotaSchema.index({ host: 1, windowStart: 1 }, { unique: true });
challengeAiQuotaSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

challengeAiQuotaSchema.statics.consume = function consume({ host, windowStart, expiresAt, limit }) {
	const filter = { host, windowStart, count: { $lt: limit } };
	return this.findOneAndUpdate(filter, { $inc: { count: 1 } }, { returnDocument: "after", runValidators: true })
		.then(async (updated) => {
			if (updated) return updated;
			const existing = await this.exists({ host, windowStart });
			if (existing) return null;
			try {
				return await this.create({ host, windowStart, expiresAt, count: 1 });
			} catch (error) {
				if (error?.code !== 11000) throw error;
				return this.findOneAndUpdate(filter, { $inc: { count: 1 } }, { returnDocument: "after", runValidators: true });
			}
		});
};

export default mongoose.model("ChallengeAiQuota", challengeAiQuotaSchema);

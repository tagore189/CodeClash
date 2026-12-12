import mongoose from "mongoose";

const JOB_STATUSES = ["queued", "running", "retry_wait", "completed", "failed"];
const authorizedQueries = new WeakSet();
function authorized(query) { authorizedQueries.add(query); return query; }

const evaluationJobSchema = new mongoose.Schema({
	evaluation: { type: mongoose.Schema.Types.ObjectId, ref: "ProductEvaluation", required: true, immutable: true },
	status: { type: String, enum: JOB_STATUSES, default: "queued", required: true },
	attemptCount: { type: Number, min: 0, max: 5, default: 0, required: true },
	maxAttempts: { type: Number, min: 1, max: 5, default: 3, required: true, immutable: true },
	leaseOwner: { type: String, maxlength: 128, default: null },
	leaseExpiresAt: { type: Date, default: null },
	nextRetryAt: { type: Date, default: () => new Date(), required: true },
	lastErrorCategory: { type: String, enum: ["transient", "permanent", "unknown", null], default: null },
	startedAt: { type: Date, default: null },
	completedAt: { type: Date, default: null },
}, { timestamps: true, strict: "throw" });

evaluationJobSchema.index({ evaluation: 1 }, { unique: true });
evaluationJobSchema.index({ status: 1, nextRetryAt: 1 });
evaluationJobSchema.index({ status: 1, leaseExpiresAt: 1 });
evaluationJobSchema.pre("save", function restrictDocumentWrites() {
	if (this.isNew) return;
	throw new Error("Existing evaluation jobs must be changed through controlled lease operations");
});
evaluationJobSchema.pre(["findOneAndUpdate", "updateOne"], function () {
	if (!authorizedQueries.has(this)) throw new Error("Direct evaluation job query updates are not supported");
	authorizedQueries.delete(this);
});
evaluationJobSchema.pre(
	["replaceOne", "findOneAndReplace", "updateMany", "deleteOne", "deleteMany", "findOneAndDelete"],
	function rejectUncontrolledWrites() {
		throw new Error("This evaluation job write operation is not supported");
	},
);
evaluationJobSchema.pre("bulkWrite", function rejectBulkWrites() {
	throw new Error("Bulk evaluation job writes are not supported");
});
evaluationJobSchema.pre("insertMany", function rejectBulkInserts() {
	throw new Error("Bulk evaluation job inserts are not supported");
});

evaluationJobSchema.statics.claimEligible = function ({ leaseOwner, leaseExpiresAt, now }) {
	return authorized(this.findOneAndUpdate({
		status: { $in: ["queued", "retry_wait"] }, nextRetryAt: { $lte: now },
		$expr: { $lt: ["$attemptCount", "$maxAttempts"] },
	}, { $set: { status: "running", leaseOwner, leaseExpiresAt, startedAt: now }, $inc: { attemptCount: 1 } }, { returnDocument: "after" }));
};
evaluationJobSchema.statics.recoverExpired = function ({ id, leaseOwner, now, session }) {
	return authorized(this.findOneAndUpdate({
		_id: id,
		status: "running",
		leaseOwner,
		leaseExpiresAt: { $lte: now },
		$expr: { $lt: ["$attemptCount", "$maxAttempts"] },
	}, { $set: { status: "retry_wait", leaseOwner: null, leaseExpiresAt: null, nextRetryAt: now } }, { returnDocument: "after", session }));
};
evaluationJobSchema.statics.failExpiredExhausted = function ({ id, leaseOwner, now, session }) {
	return authorized(this.findOneAndUpdate({
		_id: id,
		status: "running",
		leaseOwner,
		leaseExpiresAt: { $lte: now },
		$expr: { $gte: ["$attemptCount", "$maxAttempts"] },
	}, { $set: { status: "failed", completedAt: now, leaseOwner: null, leaseExpiresAt: null, lastErrorCategory: "unknown" } }, { returnDocument: "after", session }));
};
evaluationJobSchema.statics.completeExpired = function ({ id, leaseOwner, now, session }) {
	return authorized(this.findOneAndUpdate({
		_id: id,
		status: "running",
		leaseOwner,
		leaseExpiresAt: { $lte: now },
	}, { $set: { status: "completed", completedAt: now, leaseOwner: null, leaseExpiresAt: null } }, { returnDocument: "after", session }));
};
evaluationJobSchema.statics.completeOwned = function ({ id, leaseOwner, now, session }) {
	return authorized(this.findOneAndUpdate({ _id: id, status: "running", leaseOwner, leaseExpiresAt: { $gt: now } }, { $set: { status: "completed", completedAt: now, leaseOwner: null, leaseExpiresAt: null } }, { returnDocument: "after", session }));
};
evaluationJobSchema.statics.retryOrFailOwned = function ({ id, leaseOwner, now, nextRetryAt, errorCategory, session }) {
	return authorized(this.findOneAndUpdate({ _id: id, status: "running", leaseOwner, leaseExpiresAt: { $gt: now }, $expr: { $lt: ["$attemptCount", "$maxAttempts"] } }, { $set: { status: "retry_wait", nextRetryAt, leaseOwner: null, leaseExpiresAt: null, lastErrorCategory: errorCategory } }, { returnDocument: "after", session }));
};
evaluationJobSchema.statics.failOwnedExhausted = function ({ id, leaseOwner, now, errorCategory, session }) {
	return authorized(this.findOneAndUpdate({ _id: id, status: "running", leaseOwner, leaseExpiresAt: { $gt: now }, $expr: { $gte: ["$attemptCount", "$maxAttempts"] } }, { $set: { status: "failed", completedAt: now, leaseOwner: null, leaseExpiresAt: null, lastErrorCategory: errorCategory } }, { returnDocument: "after", session }));
};
evaluationJobSchema.statics.releaseOwned = function ({ id, leaseOwner, now }) {
	return authorized(this.findOneAndUpdate({
		_id: id,
		status: "running",
		leaseOwner,
		leaseExpiresAt: { $gt: now },
	}, {
		$set: { status: "retry_wait", leaseOwner: null, leaseExpiresAt: null, nextRetryAt: now },
		$inc: { attemptCount: -1 },
	}, { returnDocument: "after", runValidators: true }));
};
export { JOB_STATUSES };
export default mongoose.model("EvaluationJob", evaluationJobSchema);

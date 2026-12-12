import mongoose from "mongoose";

// Valid worker/host lifecycle transitions:
// queued -> repository_evidence_pending -> processing -> awaiting_host_review -> host_finalized
// queued/repository_evidence_pending/processing -> failed
// failed and host_finalized are terminal and cannot be reverted.
export const EVALUATION_LIFECYCLE_TRANSITIONS = Object.freeze({
	queued: ["repository_evidence_pending", "processing", "failed"],
	repository_evidence_pending: ["processing", "failed"],
	processing: ["awaiting_host_review", "failed"],
	awaiting_host_review: ["host_finalized", "failed"],
	host_finalized: [],
	failed: [],
});

const authorizedQueries = new WeakSet();
function authorized(query) { authorizedQueries.add(query); return query; }
function reviewRevisionFilter(revision) {
	return revision === 0
		? { $or: [{ hostReviewRevision: 0 }, { hostReviewRevision: { $exists: false } }] }
		: { hostReviewRevision: revision };
}

const productEvaluationSchema = new mongoose.Schema({
	submission: { type: mongoose.Schema.Types.ObjectId, ref: "ProductSubmission", required: true, immutable: true },
	challenge: { type: mongoose.Schema.Types.ObjectId, ref: "ProductChallenge", required: true, immutable: true },
	participant: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
	submissionRevision: { type: Number, required: true, min: 0, immutable: true },
	commitSha: { type: String, required: true, match: /^[0-9a-f]{40}$/, immutable: true },
	status: { type: String, enum: ["queued", "running", "completed", "failed"], default: "queued", required: true },
	lifecycleStage: { type: String, enum: ["queued", "repository_evidence_pending", "processing", "awaiting_host_review", "host_finalized", "failed"], default: "queued", required: true },
	requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
	completedAt: { type: Date },
	rubricVersion: { type: String, default: "v1", maxlength: 40, immutable: true },
	rubricSnapshot: { type: mongoose.Schema.Types.Mixed, default: undefined, immutable: true },
	providerMetadata: { type: mongoose.Schema.Types.Mixed, default: undefined },
	result: { type: mongoose.Schema.Types.Mixed, default: undefined },
	aiAssessment: { type: mongoose.Schema.Types.Mixed, default: undefined },
	hostAdjustedScores: { type: mongoose.Schema.Types.Mixed, default: undefined },
	hostFeedback: { type: String, maxlength: 5000, default: undefined },
	hostReviewRevision: { type: Number, min: 0, default: 0, required: true },
	finalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: undefined, immutable: true },
	hostReview: { type: mongoose.Schema.Types.Mixed, default: undefined },
	finalizedAt: { type: Date },
}, { timestamps: true, strict: "throw" });

productEvaluationSchema.index({ submission: 1, submissionRevision: 1 }, { unique: true });
productEvaluationSchema.index({ challenge: 1, createdAt: -1 });
productEvaluationSchema.index({ participant: 1, createdAt: -1 });

productEvaluationSchema.pre("save", function restrictSnapshotMutations() {
	if (this.isNew) return;
	const snapshotPaths = ["submission", "challenge", "participant", "submissionRevision", "commitSha", "requestedBy", "rubricVersion"];
	if (snapshotPaths.some((path) => this.isModified(path))) {
		throw new Error("Evaluation submission snapshots are immutable");
	}
});
productEvaluationSchema.pre(["findOneAndUpdate", "updateOne", "replaceOne", "findOneAndReplace"], function rejectDirectSnapshotWrites() {
	if (!authorizedQueries.has(this)) {
		throw new Error("Direct evaluation snapshot writes are not supported");
	}
	authorizedQueries.delete(this);
});
productEvaluationSchema.pre(
	["updateMany", "deleteOne", "deleteMany", "findOneAndDelete"],
	function rejectUncontrolledWrites() {
		throw new Error("This evaluation write operation is not supported");
	},
);
productEvaluationSchema.pre("bulkWrite", function rejectBulkWrites() {
	throw new Error("Bulk evaluation writes are not supported");
});
productEvaluationSchema.pre("insertMany", function rejectBulkInserts() {
	throw new Error("Bulk evaluation inserts are not supported");
});

productEvaluationSchema.statics.transitionLifecycle = function transitionLifecycle({
	id,
	fromStages,
	lifecycleStage,
	status,
	result,
	completedAt,
	session,
}) {
	if (!Array.isArray(fromStages) || fromStages.length === 0) {
		throw new Error("Lifecycle transitions require expected source stages");
	}
	const eligibleStages = fromStages.filter((stage) =>
		EVALUATION_LIFECYCLE_TRANSITIONS[stage]?.includes(lifecycleStage));
	if (eligibleStages.length === 0) throw new Error("Invalid evaluation lifecycle transition");
	return authorized(this.findOneAndUpdate(
		{ _id: id, finalizedAt: { $exists: false }, lifecycleStage: { $in: eligibleStages } },
		{ $set: { lifecycleStage, status, ...(result === undefined ? {} : { result }), ...(completedAt === undefined ? {} : { completedAt }) } },
		{ returnDocument: "after", runValidators: true, session },
	));
};

productEvaluationSchema.statics.markFailed = function markFailed({ id, completedAt, session, result }) {
	return authorized(this.findOneAndUpdate(
		{
			_id: id,
			finalizedAt: { $exists: false },
			lifecycleStage: { $in: ["queued", "repository_evidence_pending", "processing", "awaiting_host_review"] },
		},
		{ $set: { lifecycleStage: "failed", status: "failed", completedAt, ...(result === undefined ? {} : { result }) } },
		{ returnDocument: "after", runValidators: true, session },
	));
};

productEvaluationSchema.statics.storeAiAssessment = function storeAiAssessment({ id, aiAssessment, providerMetadata, completedAt, session }) {
	return authorized(this.findOneAndUpdate(
		{
			_id: id,
			finalizedAt: { $exists: false },
			lifecycleStage: { $in: ["queued", "repository_evidence_pending", "processing"] },
			$or: [{ aiAssessment: { $exists: false } }, { aiAssessment: null }],
		},
		{ $set: { aiAssessment, providerMetadata, lifecycleStage: "awaiting_host_review", status: "completed", completedAt } },
		{ returnDocument: "after", runValidators: true, session },
	));
};

productEvaluationSchema.statics.storeHostReview = function storeHostReview({
	id,
	expectedReviewRevision,
	hostAdjustedScores,
	hostFeedback,
	hostReview,
	session,
}) {
	return authorized(this.findOneAndUpdate(
		{
			_id: id,
			finalizedAt: { $exists: false },
			lifecycleStage: "awaiting_host_review",
			aiAssessment: { $exists: true, $ne: null },
			...reviewRevisionFilter(expectedReviewRevision),
		},
		{ $set: { hostAdjustedScores, hostFeedback, hostReview }, $inc: { hostReviewRevision: 1 } },
		{ returnDocument: "after", runValidators: true, session },
	));
};

productEvaluationSchema.statics.finalizeOwned = function finalizeOwned({
	id,
	expectedReviewRevision,
	finalizedBy,
	result,
	hostAdjustedScores,
	hostFeedback,
	finalizedAt,
	session,
}) {
	return authorized(this.findOneAndUpdate(
		{
			_id: id,
			finalizedAt: { $exists: false },
			lifecycleStage: "awaiting_host_review",
			aiAssessment: { $exists: true, $ne: null },
			...reviewRevisionFilter(expectedReviewRevision),
		},
		{ $set: { finalizedBy, finalizedAt, result, hostAdjustedScores, hostFeedback, lifecycleStage: "host_finalized", status: "completed" } },
		{ returnDocument: "after", runValidators: true, session },
	));
};

export default mongoose.model("ProductEvaluation", productEvaluationSchema);

import mongoose from "mongoose";

const inspectedFileSchema = new mongoose.Schema({
	path: { type: String, required: true, maxlength: 1024 },
	sizeBytes: { type: Number, required: true, min: 0 },
	blobSha: { type: String, match: /^[0-9a-f]{40,64}$/i },
	sha256: { type: String, required: true, match: /^[0-9a-f]{64}$/ },
	content: { type: String, maxlength: 204800 },
	suspiciousInstruction: { type: Boolean, default: false },
}, { _id: false });

const repositoryInspectionEvidenceSchema = new mongoose.Schema({
	evaluation: { type: mongoose.Schema.Types.ObjectId, ref: "ProductEvaluation", required: true, immutable: true },
	submission: { type: mongoose.Schema.Types.ObjectId, ref: "ProductSubmission", required: true, immutable: true },
	submissionRevision: { type: Number, required: true, min: 0, immutable: true },
	commitSha: { type: String, required: true, match: /^[0-9a-f]{40}$/i, immutable: true },
	repositoryOwner: { type: String, required: true, maxlength: 39, immutable: true },
	repositoryName: { type: String, required: true, maxlength: 100, immutable: true },
	status: { type: String, enum: ["completed", "partial", "failed"], required: true },
	files: { type: [inspectedFileSchema], default: [] },
	limitations: { type: [String], default: [], maxlength: 100 },
	errorCategory: { type: String, enum: ["invalid_repository", "missing_commit", "private_repository", "rate_limited", "github_unavailable", "timeout", "content_limits", "unexpected_error", null], default: null },
	inspectedAt: { type: Date, required: true, default: Date.now },
	expiresAt: { type: Date, required: true, default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) },
}, { timestamps: true, strict: "throw" });

repositoryInspectionEvidenceSchema.index({ evaluation: 1, submissionRevision: 1 }, { unique: true });
repositoryInspectionEvidenceSchema.index({ submission: 1, submissionRevision: 1 });
repositoryInspectionEvidenceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

repositoryInspectionEvidenceSchema.pre("save", function restrictDocumentWrites() {
	if (!this.isNew) throw new Error("Repository inspection evidence is immutable");
});
repositoryInspectionEvidenceSchema.pre(
	["findOneAndUpdate", "updateOne", "replaceOne", "findOneAndReplace", "updateMany", "deleteOne", "deleteMany", "findOneAndDelete"],
	function rejectUncontrolledWrites() {
		throw new Error("This repository evidence write operation is not supported");
	},
);
repositoryInspectionEvidenceSchema.pre("bulkWrite", function rejectBulkWrites() {
	throw new Error("Bulk repository evidence writes are not supported");
});
repositoryInspectionEvidenceSchema.pre("insertMany", function rejectBulkInserts() {
	throw new Error("Bulk repository evidence inserts are not supported");
});

export default mongoose.model("RepositoryInspectionEvidence", repositoryInspectionEvidenceSchema);

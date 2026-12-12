import mongoose from "mongoose";
import { getPublishErrors } from "../validators/productChallengeValidator.js";

const authorizedQueries = new WeakSet();

function revisionFilter(revision) {
	return revision === 0
		? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
		: { revision };
}

function registerAuthorizedQuery(query) {
	authorizedQueries.add(query);
	return query;
}

function requireActiveTransaction(session) {
	if (!session || typeof session.inTransaction !== "function" || !session.inTransaction()) {
		throw new Error("This Product Arena operation requires an active MongoDB transaction");
	}
}

const productChallengeSchema = new mongoose.Schema(
	{
		createdBy: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
			immutable: true,
		},
		sourceMode: {
			type: String,
			enum: ["manual", "ai"],
			required: true,
			immutable: true,
		},
		status: {
			type: String,
			enum: ["draft", "published", "archived"],
			default: "draft",
			required: true,
		},
		revision: { type: Number, min: 0, default: 0 },
		coordinationVersion: { type: Number, min: 0, default: 0 },
		title: { type: String, trim: true, maxlength: 120 },
		summary: { type: String, trim: true, maxlength: 280 },
		category: { type: String, trim: true, maxlength: 80 },
		difficulty: { type: String, enum: ["Beginner", "Intermediate", "Advanced"] },
		expectedDurationHours: { type: Number, min: 1, max: 1000 },
		problemStatement: { type: String, trim: true, maxlength: 20000 },
		objectives: { type: [{ type: String, trim: true, maxlength: 500 }], default: [] },
		requiredFeatures: { type: [{ type: String, trim: true, maxlength: 500 }], default: [] },
		acceptanceCriteria: { type: [{ type: String, trim: true, maxlength: 500 }], default: [] },
		constraints: { type: [{ type: String, trim: true, maxlength: 500 }], default: [] },
		bonusFeatures: { type: [{ type: String, trim: true, maxlength: 500 }], default: [] },
		allowedTechnologies: { type: [{ type: String, trim: true, maxlength: 500 }], default: [] },
		preferredTechnologies: { type: [{ type: String, trim: true, maxlength: 500 }], default: [] },
		rubricWeights: {
			type: Map,
			of: { type: Number, min: 0, max: 100, validate: Number.isInteger },
		},
		publishedAt: { type: Date },
		submissionDeadline: { type: Date },
	},
	{ timestamps: true }
);

productChallengeSchema.index({ status: 1, publishedAt: -1 });
productChallengeSchema.index({ createdBy: 1, createdAt: -1 });

productChallengeSchema.pre("validate", function validatePublishedContent() {
	if (this.status === "published") {
		for (const message of getPublishErrors(this)) {
			this.invalidate("status", message);
		}
		if (!this.publishedAt) {
			this.invalidate("publishedAt", "publishedAt is required for a published challenge");
		}
	}
});

productChallengeSchema.pre("save", function restrictDocumentWrites() {
	if (this.isNew) {
		if (this.status !== "draft") {
			throw new Error("Product Arena challenges must be created as drafts");
		}
		return;
	}

	const changedPaths = this.modifiedPaths().filter((field) => field !== "updatedAt");
	if (changedPaths.length > 0) {
		throw new Error("Existing Product Arena challenges must be changed through revision-checked services");
	}
});

productChallengeSchema.pre(
	["findOneAndUpdate", "updateOne"],
	function restrictQueryWrites() {
		if (!authorizedQueries.has(this)) {
			throw new Error("Direct Product Arena query updates are not supported");
		}
		authorizedQueries.delete(this);
	}
);

productChallengeSchema.pre(
	["replaceOne", "findOneAndReplace", "updateMany", "deleteOne", "deleteMany", "findOneAndDelete"],
	function rejectUncontrolledWrites() {
		throw new Error("This Product Arena model write operation is not supported");
	}
);

productChallengeSchema.pre("bulkWrite", function rejectBulkWrites() {
	throw new Error("Bulk Product Arena writes are not supported");
});

productChallengeSchema.pre("insertMany", function rejectBulkInserts() {
	throw new Error("Bulk Product Arena inserts are not supported");
});

productChallengeSchema.statics.updateOwnedDraft = function updateOwnedDraft({
	id,
	createdBy,
	expectedRevision,
	content,
	session,
}) {
	return registerAuthorizedQuery(this.findOneAndUpdate(
		{
			_id: id,
			createdBy,
			status: "draft",
			...revisionFilter(expectedRevision),
		},
		{
			$set: content,
			$inc: { revision: 1, coordinationVersion: 1 },
		},
		{ returnDocument: "after", runValidators: true, session },
	));
};

productChallengeSchema.statics.publishDraftRevision = function publishDraftRevision({
	id,
	createdBy,
	expectedRevision,
	publishedAt,
	submissionDeadline,
	session,
}) {
	return registerAuthorizedQuery(this.findOneAndUpdate(
		{
			_id: id,
			createdBy,
			status: "draft",
			...revisionFilter(expectedRevision),
		},
		{
			$set: { status: "published", publishedAt, submissionDeadline },
			$inc: { coordinationVersion: 1 },
		},
		{ returnDocument: "after", runValidators: true, session },
	));
};

productChallengeSchema.statics.coordinateEnrollment = function coordinateEnrollment({
	id,
	session,
}) {
	requireActiveTransaction(session);
	return registerAuthorizedQuery(this.findOneAndUpdate(
		{ _id: id, status: "published" },
		{ $inc: { coordinationVersion: 1 } },
		{ returnDocument: "after", session },
	));
};

productChallengeSchema.statics.archiveOwnedChallenge = function archiveOwnedChallenge({
	id,
	createdBy,
	session,
}) {
	requireActiveTransaction(session);
	return registerAuthorizedQuery(this.findOneAndUpdate(
		{ _id: id, createdBy, status: { $in: ["draft", "published"] } },
		{
			$set: { status: "archived" },
			$inc: { coordinationVersion: 1 },
		},
		{ returnDocument: "after", runValidators: true, session },
	));
};

export default mongoose.model("ProductChallenge", productChallengeSchema);

import mongoose from "mongoose";

const authorizedQueries = new WeakSet();
const participantEditableFields = ["repositoryUrl", "deployedUrl", "commitSha", "description"];

function pickParticipantEditableFields(content) {
	return Object.fromEntries(participantEditableFields
		.filter((field) => Object.prototype.hasOwnProperty.call(content || {}, field))
		.map((field) => [field, content[field]]));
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

const productSubmissionSchema = new mongoose.Schema(
	{
		challenge: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "ProductChallenge",
			required: true,
			immutable: true,
		},
		participant: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
			immutable: true,
		},
		repositoryUrl: {
			type: String,
			trim: true,
			required: true,
			maxlength: 2048,
		},
		deployedUrl: {
			type: String,
			trim: true,
			required: true,
			maxlength: 2048,
		},
		commitSha: {
			type: String,
			trim: true,
			required: true,
			maxlength: 64,
		},
		description: {
			type: String,
			trim: true,
			maxlength: 2000,
		},
		status: {
			type: String,
			enum: ["submitted", "withdrawn"],
			default: "submitted",
			required: true,
		},
		revision: { type: Number, min: 0, default: 0 },
	},
	{ timestamps: true }
);

productSubmissionSchema.index({ challenge: 1, participant: 1 }, { unique: true });
productSubmissionSchema.index({ participant: 1, createdAt: -1 });
productSubmissionSchema.index({ challenge: 1, status: 1, createdAt: -1 });

productSubmissionSchema.pre("validate", function validateSubmissionContent() {
	if (this.status === "submitted") {
		if (!this.repositoryUrl || typeof this.repositoryUrl !== "string") {
			this.invalidate("repositoryUrl", "repositoryUrl is required");
		}
		if (!this.deployedUrl || typeof this.deployedUrl !== "string") {
			this.invalidate("deployedUrl", "deployedUrl is required");
		}
		if (!this.commitSha || typeof this.commitSha !== "string") {
			this.invalidate("commitSha", "commitSha is required");
		}
	}
});

productSubmissionSchema.pre("save", function restrictDocumentWrites() {
	if (this.isNew) {
		if (this.status !== "submitted") {
			throw new Error("Product Arena submissions must be created as submitted");
		}
		return;
	}

	const changedPaths = this.modifiedPaths().filter((field) => field !== "updatedAt");
	if (changedPaths.length > 0) {
		throw new Error("Existing Product Arena submissions must be changed through revision-checked services");
	}
});

productSubmissionSchema.pre(
	["findOneAndUpdate", "updateOne"],
	function restrictQueryWrites() {
		if (!authorizedQueries.has(this)) {
			throw new Error("Direct Product Arena submission query updates are not supported");
		}
		authorizedQueries.delete(this);
	}
);

productSubmissionSchema.pre(
	["replaceOne", "findOneAndReplace", "updateMany", "deleteOne", "deleteMany", "findOneAndDelete"],
	function rejectUncontrolledWrites() {
		throw new Error("This Product Arena submission model write operation is not supported");
	}
);

productSubmissionSchema.pre("bulkWrite", function rejectBulkWrites() {
	throw new Error("Bulk Product Arena submission writes are not supported");
});

productSubmissionSchema.pre("insertMany", function rejectBulkInserts() {
	throw new Error("Bulk Product Arena submission inserts are not supported");
});

function revisionFilter(revision) {
	return revision === 0
		? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
		: { revision };
}

productSubmissionSchema.statics.updateOwnedSubmission = function updateOwnedSubmission({
	id,
	participant,
	expectedRevision,
	content,
	session,
}) {
	return registerAuthorizedQuery(this.findOneAndUpdate(
		{
			challenge: id,
			participant,
			status: "submitted",
			...revisionFilter(expectedRevision),
		},
		{
			$set: pickParticipantEditableFields(content),
			$inc: { revision: 1 },
		},
		{ returnDocument: "after", runValidators: true, session },
	));
};

productSubmissionSchema.statics.withdrawOwnedSubmission = function withdrawOwnedSubmission({
	id,
	participant,
	session,
}) {
	requireActiveTransaction(session);
	return registerAuthorizedQuery(this.findOneAndUpdate(
		{ _id: id, participant, status: "submitted" },
		{ $set: { status: "withdrawn" }, $inc: { revision: 1 } },
		{ returnDocument: "after", session },
	));
};

export default mongoose.model("ProductSubmission", productSubmissionSchema);

import ProductChallenge from "../models/ProductChallenge.js";
import { getPublishErrors } from "../validators/productChallengeValidator.js";
import { withProductArenaTransaction } from "./productArenaTransaction.js";

export async function listPublishedChallenges({ page, limit, skip }) {
	const publishedFilter = { status: "published" };
	const [challenges, total] = await Promise.all([
		ProductChallenge.find(publishedFilter)
			.sort({ publishedAt: -1 })
			.skip(skip)
			.limit(limit),
		ProductChallenge.countDocuments(publishedFilter),
	]);
	return {
		challenges,
		pagination: {
			page,
			limit,
			total,
			totalPages: Math.ceil(total / limit),
		},
	};
}

export async function getPublishedChallenge(id) {
	return ProductChallenge.findOne({ _id: id, status: "published" });
}

export async function createDraft(createdBy, content) {
	return ProductChallenge.create({
		...content,
		createdBy,
		sourceMode: "manual",
		status: "draft",
	});
}

export async function listHostChallenges(createdBy) {
	return ProductChallenge.find({ createdBy }).sort({ createdAt: -1 });
}

export async function getHostDraft(id, createdBy) {
	return ProductChallenge.findOne({ _id: id, createdBy, status: "draft" });
}

export async function updateHostDraft(id, createdBy, expectedRevision, content) {
	const challenge = await ProductChallenge.updateOwnedDraft({
		id,
		createdBy,
		expectedRevision,
		content,
	});
	if (challenge) return { challenge, conflict: false, notFound: false };

	const ownedChallenge = await ProductChallenge.findOne({ _id: id, createdBy });
	return {
		challenge: null,
		conflict: Boolean(ownedChallenge),
		notFound: !ownedChallenge,
	};
}

export async function publishHostDraft(id, createdBy) {
	const draft = await getHostDraft(id, createdBy);
	if (!draft) return { challenge: null, errors: [], conflict: false };
	const errors = getPublishErrors(draft);
	if (errors.length > 0) return { challenge: null, errors, conflict: false };

	const publishedAt = new Date();
	const submissionDeadline = new Date(
		publishedAt.getTime() + Number(draft.expectedDurationHours) * 60 * 60 * 1000,
	);

	const challenge = await ProductChallenge.publishDraftRevision({
		id,
		createdBy,
		expectedRevision: Number.isSafeInteger(draft.revision) ? draft.revision : 0,
		publishedAt,
		submissionDeadline,
	});
	return { challenge, errors: [], conflict: !challenge };
}

export async function archiveHostChallenge(id, createdBy, transactionOptions) {
	return withProductArenaTransaction(
		(session) => ProductChallenge.archiveOwnedChallenge({ id, createdBy, session }),
		transactionOptions,
	);
}

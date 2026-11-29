import ProductChallenge from "../models/ProductChallenge.js";
import ProductEnrollment from "../models/ProductEnrollment.js";
import ProductSubmission from "../models/ProductSubmission.js";
import { pickParticipantEditableFields } from "../validators/productSubmissionValidator.js";

function isPublishedSubmissionChallenge(challenge) {
	return challenge && challenge.status === "published";
}

export async function createSubmission(challengeId, participantId, content) {
	const challenge = await ProductChallenge.findOne({
		_id: challengeId,
		status: "published",
	});
	if (!isPublishedSubmissionChallenge(challenge)) return { submission: null, error: "Published challenge not found", conflict: false };

	const now = new Date();
	if (challenge.submissionDeadline && now > challenge.submissionDeadline) {
		return { submission: null, error: "Submission deadline has passed", conflict: false };
	}

	const enrollment = await ProductEnrollment.findOne({
		challenge: challengeId,
		participant: participantId,
		status: "enrolled",
	});
	if (!enrollment) {
		return { submission: null, error: "You must enroll in this challenge before submitting", conflict: false };
	}

	const existing = await ProductSubmission.findOne({
		challenge: challengeId,
		participant: participantId,
	});
	if (existing) {
		return { submission: null, error: "You have already submitted for this challenge", conflict: true };
	}

	const safeContent = pickParticipantEditableFields(content);
	try {
		const submission = await ProductSubmission.create({
			challenge: challengeId,
			participant: participantId,
			status: "submitted",
			revision: 0,
			...safeContent,
		});
		return { submission, error: null, conflict: false };
	} catch (error) {
		if (error?.code === 11000) {
			return { submission: null, error: "You have already submitted for this challenge", conflict: true };
		}
		throw error;
	}
}

export async function getMySubmission(challengeId, participantId) {
	return ProductSubmission.findOne({
		challenge: challengeId,
		participant: participantId,
		status: "submitted",
	});
}

export async function updateMySubmission(challengeId, participantId, expectedRevision, content) {
	const challenge = await ProductChallenge.findOne({
		_id: challengeId,
		status: "published",
	});
	if (!isPublishedSubmissionChallenge(challenge)) return { submission: null, error: "Published challenge not found", conflict: false };

	const now = new Date();
	if (challenge.submissionDeadline && now > challenge.submissionDeadline) {
		return { submission: null, error: "Submission deadline has passed", conflict: false };
	}

	const safeContent = pickParticipantEditableFields(content);
	const submission = await ProductSubmission.updateOwnedSubmission({
		id: challengeId,
		participant: participantId,
		expectedRevision,
		content: safeContent,
	});
	if (submission) return { submission, conflict: false, notFound: false };

	const ownedSubmission = await ProductSubmission.findOne({
		challenge: challengeId,
		participant: participantId,
	});
	return {
		submission: null,
		conflict: Boolean(ownedSubmission),
		notFound: !ownedSubmission,
	};
}

export async function listChallengeSubmissions(challengeId, createdBy, { page, limit, skip }) {
	const challenge = await ProductChallenge.findOne({
		_id: challengeId,
		createdBy,
	});
	if (!challenge) return { submissions: [], pagination: null, error: "Challenge not found" };

	const filter = { challenge: challengeId, status: "submitted" };
	const [submissions, total] = await Promise.all([
		ProductSubmission.find(filter)
			.sort({ createdAt: -1 })
			.skip(skip)
			.limit(limit)
			.populate("participant", "username email profile.fullName"),
		ProductSubmission.countDocuments(filter),
	]);
	return {
		submissions,
		pagination: {
			page,
			limit,
			total,
			totalPages: Math.ceil(total / limit),
		},
		error: null,
	};
}

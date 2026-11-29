import mongoose from "mongoose";
import ProductChallenge from "../models/ProductChallenge.js";
import ProductSubmission from "../models/ProductSubmission.js";
import ProductEvaluation from "../models/ProductEvaluation.js";
import EvaluationJob from "../models/EvaluationJob.js";
import { withProductArenaTransaction } from "./productArenaTransaction.js";
import { resolveEvaluationRubric } from "../ai/evaluationOutput.js";

const SHA = /^[0-9a-f]{40}$/;
function stringId(value) { return String(value?._id ?? value); }

export async function requestEvaluation({ challengeId, submissionId, hostId, transactionOptions }) {
	const challenge = await ProductChallenge.findOne({ _id: challengeId, createdBy: hostId, status: "published" });
	if (!challenge) return { error: "Challenge not found" };
	const submission = await ProductSubmission.findOne({ _id: submissionId, challenge: challengeId, status: "submitted" });
	if (!submission || !mongoose.isObjectIdOrHexString(submission.participant) || !SHA.test(submission.commitSha || "")) return { error: "Submission not found" };
	const revision = Number.isSafeInteger(submission.revision) ? submission.revision : 0;
	const existing = await ProductEvaluation.findOne({ submission: submissionId, submissionRevision: revision });
	if (existing) return { evaluation: existing, created: false };
	try {
		let created;
		const rubric = resolveEvaluationRubric(challenge);
		await withProductArenaTransaction(async (session) => {
			const evaluations = await ProductEvaluation.create([{
				submission: submissionId, challenge: challengeId, participant: submission.participant,
				submissionRevision: revision, commitSha: submission.commitSha.toLowerCase(), requestedBy: hostId,
				status: "queued", lifecycleStage: "repository_evidence_pending",
				rubricVersion: rubric.version,
				rubricSnapshot: rubric,
			}], { session });
			const evaluation = evaluations[0];
			await EvaluationJob.create([{ evaluation: evaluation._id, status: "queued", attemptCount: 0, maxAttempts: 3 }], { session });
			created = evaluation;
		}, transactionOptions);
		return { evaluation: created, created: true };
	} catch (error) {
		if (error?.code === 11000) {
			const duplicate = await ProductEvaluation.findOne({ submission: submissionId, submissionRevision: revision });
			if (duplicate) return { evaluation: duplicate, created: false };
		}
		throw error;
	}
}

export async function getEvaluationForActor(evaluationId, actor) {
	const evaluation = await ProductEvaluation.findById(evaluationId);
	if (!evaluation) return null;
	if (actor.role === "participant" && stringId(evaluation.participant) === stringId(actor._id)) return evaluation;
	if (actor.role === "host") {
		const challenge = await ProductChallenge.findOne({ _id: evaluation.challenge, createdBy: actor._id });
		if (challenge) return evaluation;
	}
	return null;
}

export function publicEvaluationView(evaluation) {
	return {
		_id: evaluation._id,
		challenge: evaluation.challenge,
		submission: evaluation.submission,
		submissionRevision: evaluation.submissionRevision,
		commitSha: evaluation.commitSha,
		status: evaluation.status,
		lifecycleStage: evaluation.lifecycleStage,
		rubricVersion: evaluation.rubricSnapshot?.version || evaluation.rubricVersion,
		createdAt: evaluation.createdAt,
		completedAt: evaluation.completedAt,
		finalizedAt: evaluation.finalizedAt,
	};
}

export async function listChallengeEvaluationsForHost(challengeId, hostId) {
	const challenge = await ProductChallenge.findOne({ _id: challengeId, createdBy: hostId });
	if (!challenge) return null;
	const evaluations = await ProductEvaluation.find({ challenge: challengeId }).sort({ createdAt: -1 });
	return evaluations.map(publicEvaluationView);
}

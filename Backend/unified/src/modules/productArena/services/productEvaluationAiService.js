import mongoose from "mongoose";
import { getConfig } from "../../../config.js";
import ProductChallenge from "../models/ProductChallenge.js";
import ProductSubmission from "../models/ProductSubmission.js";
import ProductEvaluation from "../models/ProductEvaluation.js";
import RepositoryInspectionEvidence from "../models/RepositoryInspectionEvidence.js";
import EvaluationJob from "../models/EvaluationJob.js";
import { createAiProvider } from "../ai/provider.js";
import { buildEvidenceEvaluationPrompt } from "../ai/evaluationPrompt.js";
import {
	calculateWeightedScore,
	resolveEvaluationRubric,
	validateAiEvaluationOutput,
} from "../ai/evaluationOutput.js";
import {
	completeEvaluationJob,
	completeEvaluationWithEvaluation,
	retryEvaluationJob,
} from "./evaluationJobService.js";
import { withProductArenaTransaction } from "./productArenaTransaction.js";
import { assertHostAiUsageAllowed, requireHostIdentity } from "./aiQuotaService.js";

let providerOverride;
export function setProductArenaEvaluationAiProviderForTests(provider) { providerOverride = provider; }
function provider() { return providerOverride || createAiProvider(getConfig().productArenaAi); }
function stringId(value) { return String(value?._id ?? value); }

// Fixed UTC hourly buckets are shared across application instances. Quota is consumed
// after evidence/identity validation but before provider execution. It is not refunded
// for provider timeouts or failures; this avoids retries bypassing the limit.
export async function assertEvaluationUsageAllowed(hostId, now = new Date()) {
	return assertHostAiUsageAllowed(hostId, "evaluation", now);
}

function evidenceRefs(evidence) {
	const refs = new Set([
		`commit:${evidence.commitSha}`,
		`repository:${evidence.repositoryOwner}/${evidence.repositoryName}`,
	]);
	for (const file of evidence.files || []) {
		refs.add(`file:${file.path}`);
		refs.add(`sha256:${file.sha256}`);
	}
	return [...refs];
}

export async function validateEvaluationEvidenceContext(evaluationId) {
	if (!mongoose.isObjectIdOrHexString(evaluationId)) return { error: "Invalid evaluation identifier" };
	const evaluation = await ProductEvaluation.findById(evaluationId);
	if (!evaluation) return { error: "Evaluation not found" };
	const submission = await ProductSubmission.findOne({
		_id: evaluation.submission,
		challenge: evaluation.challenge,
		participant: evaluation.participant,
		status: "submitted",
		revision: evaluation.submissionRevision,
		commitSha: evaluation.commitSha,
	});
	if (!submission) return { error: "Submission revision not found" };
	const challenge = await ProductChallenge.findOne({
		_id: evaluation.challenge,
		status: "published",
	});
	if (!challenge) return { error: "Challenge snapshot not found" };
	const evidence = await RepositoryInspectionEvidence.findOne({
		evaluation: evaluation._id,
		submission: evaluation.submission,
		submissionRevision: evaluation.submissionRevision,
		commitSha: evaluation.commitSha,
	});
	if (!evidence || evidence.status === "failed") return { error: "Required repository evidence not found" };
	const repository = evidence.repositoryOwner && evidence.repositoryName;
	if (!repository) return { error: "Repository evidence is not verifiable" };
	const rubric = evaluation.rubricSnapshot || resolveEvaluationRubric(challenge);
	if (!rubric?.criteria || rubric.criteria.reduce((sum, item) => sum + item.weight, 0) !== 100) {
		return { error: "Evaluation rubric snapshot is invalid" };
	}
	return { evaluation, submission, challenge, evidence, rubric };
}

export async function generateProvisionalEvaluation(evaluationId, { leaseOwner, hostId, now = new Date(), transactionOptions } = {}) {
	requireHostIdentity(hostId);
	if (typeof leaseOwner !== "string" || leaseOwner.length === 0 || leaseOwner.length > 128) {
		throw new Error("Evaluation AI execution requires an active worker lease");
	}
	const context = await validateEvaluationEvidenceContext(evaluationId);
	if (context.error) return { error: context.error };
	const { evaluation, submission, challenge, evidence, rubric } = context;
	if (stringId(challenge.createdBy) !== stringId(hostId)) return { error: "Evaluation not found" };
	const jobLease = await EvaluationJob.findOne({
		evaluation: evaluation._id,
		status: "running",
		leaseOwner,
		leaseExpiresAt: { $gt: new Date() },
	});
	if (!jobLease) return { conflict: true, evaluation };
	if (evaluation.finalizedAt) {
		await completeEvaluationWithEvaluation({
			id: jobLease._id,
			evaluationId: evaluation._id,
			leaseOwner,
			now,
			transactionOptions,
		});
		return { conflict: true, evaluation };
	}
	if (evaluation.aiAssessment) {
		await completeEvaluationWithEvaluation({
			id: jobLease._id,
			evaluationId: evaluation._id,
			leaseOwner,
			now,
			transactionOptions,
		});
		return { evaluation, duplicate: true };
	}
	await assertEvaluationUsageAllowed(hostId, new Date());

	const prompt = buildEvidenceEvaluationPrompt({ challenge, submission, evaluation, evidence, rubric });
	const raw = await provider().generate({ prompt, maxResponseBytes: getConfig().productArenaAi.maxResponseBytes });
	const parsed = validateAiEvaluationOutput(raw, { rubric, evidenceRefs: evidenceRefs(evidence) });
	const calculated = calculateWeightedScore(rubric, parsed.criteria);
	const assessment = {
		schemaVersion: 1,
		rubricVersion: rubric.version,
		criteria: calculated.criteria.map((criterion) => {
			const ai = parsed.criteria.find((item) => item.criterionId === criterion.criterionId);
			return { ...ai, weight: criterion.weight, weightedContribution: criterion.weightedContribution };
		}),
		strengths: parsed.strengths,
		weaknesses: parsed.weaknesses,
		unverifiedRequirements: parsed.unverifiedRequirements,
		securityObservations: parsed.securityObservations,
		limitations: [...new Set([...(parsed.limitations || []), ...(evidence.limitations || [])])],
		overallSummary: parsed.overallSummary,
		proposedOverallScore: calculated.total,
	};

	let updated;
	await withProductArenaTransaction(async (session) => {
		const completedAt = new Date();
		const current = await ProductEvaluation.findById(evaluation._id).session(session);
		if (!current) throw new Error("Evaluation snapshot not found");
		if (current.finalizedAt) {
			throw new Error("Evaluation is already finalized");
		}
		if (current.aiAssessment) {
			updated = current;
			if (leaseOwner) {
				const job = await EvaluationJob.findOne({ evaluation: evaluation._id }).session(session);
				if (!job?._id) throw new Error("Evaluation job not found");
				if (current.lifecycleStage !== "awaiting_host_review") {
					const reconciled = await ProductEvaluation.transitionLifecycle({
						id: evaluation._id,
						fromStages: ["queued", "repository_evidence_pending", "processing"],
						lifecycleStage: "awaiting_host_review",
						status: "completed",
						completedAt: current.completedAt || completedAt,
						session,
					});
					if (!reconciled) throw new Error("Evaluation assessment could not be reconciled");
				}
				const completed = await completeEvaluationJob({ id: job._id, leaseOwner, now: new Date(), session });
				if (!completed) throw new Error("Evaluation lease is stale or expired");
			}
			return;
		}
		updated = await ProductEvaluation.storeAiAssessment({
			id: evaluation._id,
			aiAssessment: assessment,
			providerMetadata: { schemaVersion: 1, rubricVersion: rubric.version },
			completedAt,
			session,
		});
		if (!updated) throw new Error("Evaluation assessment could not be stored");
		if (leaseOwner) {
			const job = await EvaluationJob.findOne({ evaluation: evaluation._id }).session(session);
			if (!job?._id) throw new Error("Evaluation job not found");
			const completed = await completeEvaluationJob({ id: job._id, leaseOwner, now: new Date(), session });
			if (!completed) throw new Error("Evaluation lease is stale or expired");
		}
	}, transactionOptions);
	if (updated) {
		return { evaluation: updated, assessment, duplicate: false };
	}
	const latest = await ProductEvaluation.findById(evaluation._id);
	return latest?.aiAssessment ? { evaluation: latest, assessment: latest.aiAssessment, duplicate: true } : { error: "Evaluation assessment could not be stored" };
}

export async function generateAiEvaluation(evaluationId, options = {}) {
	return generateProvisionalEvaluation(evaluationId, options);
}

export async function runEvaluationJob({ job, leaseOwner, hostId, now = new Date(), transactionOptions } = {}) {
	if (!job?.evaluation) return { error: "Invalid evaluation job" };
	requireHostIdentity(hostId);
	try {
		const result = await generateProvisionalEvaluation(String(job.evaluation), { leaseOwner, hostId, now, transactionOptions });
		return result.error ? { error: result.error } : result;
	} catch (error) {
		if (leaseOwner) {
			await retryEvaluationJob({
				id: job._id,
				leaseOwner,
				now: new Date(),
				errorCategory: error?.name === "AiProviderTimeoutError" ? "transient" : "permanent",
				transactionOptions,
			});
		}
		throw error;
	}
}

export async function getAiAssessmentForActor(evaluationId, actor) {
	if (!mongoose.isObjectIdOrHexString(evaluationId)) return null;
	const evaluation = await ProductEvaluation.findById(evaluationId);
	if (!evaluation) return null;
	if (actor.role === "host") {
		const challenge = await ProductChallenge.findOne({ _id: evaluation.challenge, createdBy: actor._id });
		if (!challenge) return null;
	} else if (actor.role === "participant") {
		if (stringId(evaluation.participant) !== stringId(actor._id) || !evaluation.finalizedAt) return null;
	} else return null;
	const assessment = evaluation.aiAssessment;
	if (!assessment && !evaluation.finalizedAt) return evaluation.aiAssessment ? evaluation : null;
	return {
		evaluation: evaluation._id,
		status: evaluation.lifecycleStage,
		rubricVersion: evaluation.rubricSnapshot?.version || evaluation.rubricVersion,
		rubric: evaluation.rubricSnapshot,
		aiAssessment: assessment,
		hostAdjustedScores: evaluation.hostAdjustedScores,
		hostFeedback: evaluation.hostFeedback,
		result: evaluation.finalizedAt ? evaluation.result : undefined,
		finalizedAt: evaluation.finalizedAt,
	};
}

export async function submitHostReview(evaluationId, hostId, { criterionScores, feedback }) {
	if (!mongoose.isObjectIdOrHexString(evaluationId)) return { error: "Invalid evaluation identifier" };
	if (feedback !== undefined && (typeof feedback !== "string" || feedback.length > 5000)) return { error: "Invalid host feedback" };
	const normalizedFeedback = typeof feedback === "string" ? feedback : "";
	const evaluation = await ProductEvaluation.findById(evaluationId);
	if (!evaluation) return { error: "Evaluation not found" };
	const challenge = await ProductChallenge.findOne({ _id: evaluation.challenge, createdBy: hostId });
	if (!challenge) return { error: "Evaluation not found" };
	if (evaluation.finalizedAt || evaluation.lifecycleStage !== "awaiting_host_review" || !evaluation.aiAssessment) {
		return { conflict: true };
	}
	const rubric = evaluation.rubricSnapshot;
	if (!rubric?.criteria || !plainObject(criterionScores)) return { error: "Invalid host-adjusted scores" };
	const adjusted = {};
	for (const criterion of rubric.criteria) {
		const score = criterionScores[criterion.criterionId];
		if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 100) return { error: "Invalid host-adjusted scores" };
		adjusted[criterion.criterionId] = score;
	}
	if (Object.keys(criterionScores).some((id) => !rubric.criteria.some((criterion) => criterion.criterionId === id))) return { error: "Unknown host-adjusted criterion" };
	const calculated = calculateWeightedScore(rubric, rubric.criteria.map((criterion) => ({ criterionId: criterion.criterionId, score: adjusted[criterion.criterionId] })));
	const review = await ProductEvaluation.storeHostReview({
		id: evaluation._id,
		expectedReviewRevision: Number.isSafeInteger(evaluation.hostReviewRevision) ? evaluation.hostReviewRevision : 0,
		hostAdjustedScores: adjusted,
		hostFeedback: normalizedFeedback,
		hostReview: { adjustedAt: new Date(), finalProposedScore: calculated.total },
	});
	return review ? { evaluation: review, finalProposedScore: calculated.total } : { conflict: true };
}

function plainObject(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }

export async function finalizeEvaluation(evaluationId, hostId, { criterionScores, feedback, confirmation } = {}) {
	if (confirmation !== true) return { error: "Finalization confirmation is required" };
	const review = await submitHostReview(evaluationId, hostId, { criterionScores, feedback });
	if (review.error || review.conflict) return review;
	const evaluation = review.evaluation;
	if (!evaluation?.aiAssessment) return { error: "AI assessment is not available" };
	const rubric = evaluation.rubricSnapshot;
	const calculated = calculateWeightedScore(rubric, rubric.criteria.map((criterion) => ({ criterionId: criterion.criterionId, score: review.evaluation.hostAdjustedScores[criterion.criterionId] })));
	const result = {
		status: "finalized",
		rubricVersion: rubric.version,
		submissionRevision: evaluation.submissionRevision,
		commitSha: evaluation.commitSha,
		aiProposedScore: evaluation.aiAssessment.proposedOverallScore,
		hostAdjustedScores: review.evaluation.hostAdjustedScores,
		hostFeedback: review.evaluation.hostFeedback,
		finalScore: calculated.total,
		criteria: calculated.criteria,
		finalizedBy: hostId,
	};
	const finalized = await ProductEvaluation.finalizeOwned({
		id: evaluationId,
		expectedReviewRevision: evaluation.hostReviewRevision,
		finalizedBy: hostId,
		result,
		hostAdjustedScores: review.evaluation.hostAdjustedScores,
		hostFeedback: review.evaluation.hostFeedback,
		finalizedAt: new Date(),
	});
	return finalized ? { evaluation: finalized, result } : { conflict: true };
}

import EvaluationJob from "../models/EvaluationJob.js";
import ProductEvaluation from "../models/ProductEvaluation.js";
import { withProductArenaTransaction } from "./productArenaTransaction.js";

const MAX_LEASE_MS = 5 * 60 * 1000;
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000;

function validOwner(owner) {
	return typeof owner === "string" && owner.length > 0 && owner.length <= 128;
}

async function markEvaluationFailed(session, evaluationId, now) {
	const failed = await ProductEvaluation.markFailed({
		id: evaluationId,
		completedAt: now,
		session,
	});
	if (failed) return;

	const current = await ProductEvaluation.findById(evaluationId).session(session);
	if (current?.lifecycleStage !== "failed" || current.status !== "failed") {
		throw new Error("Evaluation could not be marked failed");
	}
}

export async function claimEvaluationJob({ leaseOwner, leaseMs = 60000, now = new Date() }) {
	if (!validOwner(leaseOwner) || !Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > MAX_LEASE_MS) {
		throw new Error("Invalid job lease");
	}
	return EvaluationJob.claimEligible({ leaseOwner, now, leaseExpiresAt: new Date(now.getTime() + leaseMs) });
}

export async function recoverExpiredEvaluationJob({ now = new Date(), transactionOptions } = {}) {
	let recovered = null;
	await withProductArenaTransaction(async (session) => {
		const expired = await EvaluationJob.findOne({
			status: "running",
			leaseExpiresAt: { $lte: now },
		}).sort({ leaseExpiresAt: 1 }).session(session);
		if (!expired) return;

		const evaluation = await ProductEvaluation.findById(expired.evaluation).session(session);
		if (evaluation?.finalizedAt || evaluation?.lifecycleStage === "host_finalized" || evaluation?.aiAssessment) {
			recovered = await EvaluationJob.completeExpired({
				id: expired._id,
				leaseOwner: expired.leaseOwner,
				now,
				session,
			});
			if (!recovered) throw new Error("Expired evaluation job changed during recovery");
			return;
		}

		if (expired.attemptCount >= expired.maxAttempts) {
			recovered = await EvaluationJob.failExpiredExhausted({
				id: expired._id,
				leaseOwner: expired.leaseOwner,
				now,
				session,
			});
			if (!recovered) throw new Error("Expired evaluation job changed during failure recovery");
			await markEvaluationFailed(session, expired.evaluation, now);
			return;
		}

		recovered = await EvaluationJob.recoverExpired({
			id: expired._id,
			leaseOwner: expired.leaseOwner,
			now,
			session,
		});
		if (!recovered) throw new Error("Expired evaluation job changed during retry recovery");
	}, transactionOptions);
	return recovered;
}

export async function retryEvaluationJob({
	id,
	leaseOwner,
	delayMs = 60000,
	errorCategory = "unknown",
	now = new Date(),
	transactionOptions,
}) {
	if (!validOwner(leaseOwner) || !Number.isInteger(delayMs) || delayMs < 0 || delayMs > MAX_RETRY_DELAY_MS
		|| !["transient", "permanent", "unknown"].includes(errorCategory)) {
		throw new Error("Invalid job retry");
	}

	let outcome = null;
	await withProductArenaTransaction(async (session) => {
		const job = await EvaluationJob.findById(id).session(session);
		if (!job || job.status !== "running" || job.leaseOwner !== leaseOwner || !job.leaseExpiresAt || job.leaseExpiresAt <= now) {
			return;
		}

		const evaluation = await ProductEvaluation.findById(job.evaluation).session(session);
		if (evaluation?.finalizedAt || evaluation?.lifecycleStage === "host_finalized" || evaluation?.aiAssessment) {
			outcome = await EvaluationJob.completeOwned({ id, leaseOwner, now, session });
			if (!outcome) throw new Error("Evaluation lease changed while completing persisted assessment");
			return;
		}

		outcome = await EvaluationJob.retryOrFailOwned({
			id,
			leaseOwner,
			now,
			nextRetryAt: new Date(now.getTime() + delayMs),
			errorCategory,
			session,
		});
		if (outcome) return;

		outcome = await EvaluationJob.failOwnedExhausted({ id, leaseOwner, now, errorCategory, session });
		if (!outcome) return;
		await markEvaluationFailed(session, job.evaluation, now);
	}, transactionOptions);
	return outcome;
}

export async function completeEvaluationJob({ id, leaseOwner, now = new Date(), session }) {
	if (!validOwner(leaseOwner)) throw new Error("Invalid job lease owner");
	return EvaluationJob.completeOwned({ id, leaseOwner, now, session });
}

export async function completeEvaluationWithEvaluation({
	id,
	evaluationId,
	leaseOwner,
	now = new Date(),
	transactionOptions,
}) {
	if (!validOwner(leaseOwner)) throw new Error("Invalid job lease owner");
	let result;
	await withProductArenaTransaction(async (session) => {
		const evaluation = await ProductEvaluation.findById(evaluationId).session(session);
		if (!evaluation) throw new Error("Evaluation snapshot not found");
		if (evaluation.lifecycleStage === "failed" || evaluation.status === "failed") {
			throw new Error("Failed evaluations cannot complete successfully");
		}
		if (!evaluation.finalizedAt && evaluation.lifecycleStage !== "host_finalized") {
			if (evaluation.aiAssessment && evaluation.lifecycleStage !== "awaiting_host_review") {
				const reconciled = await ProductEvaluation.transitionLifecycle({
					id: evaluationId,
					fromStages: ["queued", "repository_evidence_pending", "processing"],
					lifecycleStage: "awaiting_host_review",
					status: "completed",
					completedAt: evaluation.completedAt || now,
					session,
				});
				if (!reconciled) throw new Error("Evaluation assessment could not be reconciled");
			} else if (!evaluation.aiAssessment) {
				throw new Error("Evaluation assessment is not available");
			}
		}
		result = await EvaluationJob.completeOwned({ id, leaseOwner, now: new Date(), session });
		if (!result) throw new Error("Evaluation lease is stale or expired");
	}, transactionOptions);
	return result;
}

export async function releaseEvaluationJob({ id, leaseOwner, now = new Date() }) {
	if (!validOwner(leaseOwner)) throw new Error("Invalid job lease owner");
	return EvaluationJob.releaseOwned({ id, leaseOwner, now });
}

import { randomUUID } from "node:crypto";
import EvaluationJob from "../models/EvaluationJob.js";
import ProductEvaluation from "../models/ProductEvaluation.js";
import {
	claimEvaluationJob,
	completeEvaluationWithEvaluation,
	releaseEvaluationJob,
	recoverExpiredEvaluationJob,
	retryEvaluationJob,
} from "./evaluationJobService.js";
import { inspectEvaluationRepository } from "./repositoryInspectionService.js";
import { generateAiEvaluation } from "./productEvaluationAiService.js";

export function startEvaluationWorker({
	pollIntervalMs = 5000,
	concurrency = 2,
	leaseMs = 60000,
	logger = console,
	dependencies = {},
} = {}) {
	if (!Number.isInteger(pollIntervalMs) || pollIntervalMs < 1000 || pollIntervalMs > 300000) throw new Error("Invalid evaluation worker polling interval");
	if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 10) throw new Error("Invalid evaluation worker concurrency");
	if (!Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > 300000) throw new Error("Invalid evaluation worker lease");

	const leaseOwner = `product-evaluation-worker-${randomUUID()}`;
	let stopping = false;
	let timer = null;
	let cyclePromise = null;
	let stopPromise = null;
	const active = new Set();
	const claimJob = dependencies.claimJob || claimEvaluationJob;
	const recoverExpiredJob = dependencies.recoverExpiredJob || recoverExpiredEvaluationJob;
	const releaseJob = dependencies.releaseJob || releaseEvaluationJob;
	const inspectRepository = dependencies.inspectRepository || inspectEvaluationRepository;
	const generateEvaluation = dependencies.generateEvaluation || generateAiEvaluation;

	async function reconcilePersistedAssessment(job, evaluation, owner, now) {
		await completeEvaluationWithEvaluation({
			id: job._id,
			evaluationId: evaluation._id,
			leaseOwner: owner,
			now,
		});
	}

	async function completeEvaluationJobForStaleJob(job, owner, now) {
		await completeEvaluationWithEvaluation({
			id: job._id,
			evaluationId: job.evaluation,
			leaseOwner: owner,
			now,
		});
	}

	async function processJob(job) {
		if (dependencies.processJob) return dependencies.processJob(job);
		const now = new Date();
		try {
			const evaluation = await ProductEvaluation.findById(job.evaluation);
			if (!evaluation) throw new Error("Evaluation snapshot not found");
			if (evaluation.finalizedAt || evaluation.lifecycleStage === "host_finalized") {
				await completeEvaluationJobForStaleJob(job, leaseOwner, now);
				return;
			}
			if (evaluation.aiAssessment) {
				await reconcilePersistedAssessment(job, evaluation, leaseOwner, now);
				return;
			}
			await ProductEvaluation.transitionLifecycle({
				id: evaluation._id,
				fromStages: ["queued", "repository_evidence_pending", "processing"],
				lifecycleStage: "processing",
				status: "running",
			});
			const inspection = await inspectRepository({
				evaluationId: String(evaluation._id),
				hostId: evaluation.requestedBy,
				now,
			});
			if (inspection.error || inspection.failed) {
				const errorCategory = inspection.evidence?.errorCategory === "timeout" || inspection.evidence?.errorCategory === "rate_limited"
					? "transient"
					: "permanent";
				await retryEvaluationJob({
					id: job._id,
					leaseOwner,
					delayMs: errorCategory === "transient" ? 60000 : 0,
					errorCategory,
					now: new Date(),
				});
				logger.warn?.("Evaluation evidence stage did not complete", { jobId: String(job._id) });
				return;
			}
			const result = await generateEvaluation(String(evaluation._id), {
				hostId: evaluation.requestedBy,
				leaseOwner,
				now,
			});
			if (result.error) {
				await retryEvaluationJob({
					id: job._id,
					leaseOwner,
					delayMs: 60000,
					errorCategory: "permanent",
					now: new Date(),
				});
				return;
			}
			logger.info?.("Evaluation assessment stored", { jobId: String(job._id) });
		} catch (error) {
			try {
				await retryEvaluationJob({
					id: job._id,
					leaseOwner,
					delayMs: 60000,
					errorCategory: error?.name === "AiProviderTimeoutError" ? "transient" : "unknown",
					now: new Date(),
				});
			} catch (retryError) {
				logger.error?.("Evaluation job retry could not be persisted", {
					jobId: String(job._id),
					error: retryError?.message,
				});
				return;
			}
			logger.warn?.("Evaluation job retry scheduled", { jobId: String(job._id) });
		}
	}

	function runCycle() {
		if (stopping) return Promise.resolve();
		if (cyclePromise) return cyclePromise;
		cyclePromise = (async () => {
			try {
				await recoverExpiredJob();
				if (stopping) return;
				const promises = [];
				for (let index = 0; index < concurrency; index += 1) {
					if (stopping) break;
					const job = await claimJob({ leaseOwner, leaseMs, now: new Date() });
					if (!job) break;
					if (stopping) {
						try {
							await releaseJob({ id: job._id, leaseOwner, now: new Date() });
						} catch (error) {
							logger.error?.("Evaluation job claim could not be released during shutdown", {
								jobId: String(job._id),
								error: error?.message,
							});
						}
						break;
					}
					const promise = processJob(job).finally(() => active.delete(promise));
					active.add(promise);
					promises.push(promise);
				}
				await Promise.allSettled(promises);
			} catch (error) {
				logger.error?.("Evaluation worker polling cycle failed", { error: error?.message });
			}
		})().finally(() => { cyclePromise = null; });
		return cyclePromise;
	}

	function pause() {
		stopping = true;
		if (timer) {
			clearInterval(timer);
			timer = null;
		}
	}

	async function drain({ timeoutMs } = {}) {
		const work = (async () => {
			if (cyclePromise) await cyclePromise;
			await Promise.allSettled([...active]);
		})();
		if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
			await work;
			return { drained: true };
		}
		let timeoutHandle;
		const timedOut = await Promise.race([
			work.then(() => false),
			new Promise((resolve) => {
				timeoutHandle = setTimeout(() => resolve(true), timeoutMs);
				timeoutHandle.unref?.();
			}),
		]);
		if (timeoutHandle) clearTimeout(timeoutHandle);
		return { drained: !timedOut };
	}

	function stop(options) {
		if (stopPromise) return stopPromise;
		pause();
		stopPromise = drain(options);
		return stopPromise;
	}

	timer = setInterval(runCycle, pollIntervalMs);
	runCycle();

	return { pause, drain, stop, leaseOwner };
}

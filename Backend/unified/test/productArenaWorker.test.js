import assert from "node:assert/strict";
import test from "node:test";
import { startEvaluationWorker } from "../src/modules/productArena/services/evaluationWorker.js";
import ProductEvaluation from "../src/modules/productArena/models/ProductEvaluation.js";

function deferred() {
	let resolve;
	const promise = new Promise((complete) => { resolve = complete; });
	return { promise, resolve };
}

async function waitFor(predicate) {
	for (let attempt = 0; attempt < 50; attempt += 1) {
		if (predicate()) return;
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
	throw new Error("Timed out waiting for worker state");
}

test("shutdown during a recovery cycle prevents subsequent job claims", async () => {
	const recovery = deferred();
	let recoveryStarted = false;
	let claims = 0;
	const worker = startEvaluationWorker({
		dependencies: {
			recoverExpiredJob() { recoveryStarted = true; return recovery.promise; },
			claimJob: async () => { claims += 1; return null; },
		},
	});

	await waitFor(() => recoveryStarted);
	const stopped = worker.stop();
	recovery.resolve();
	await stopped;
	assert.equal(claims, 0);
});

test("shutdown during an atomic claim releases the unstarted lease", async () => {
	const claim = deferred();
	const claimStarted = deferred();
	let released = 0;
	let processed = 0;
	const worker = startEvaluationWorker({
		dependencies: {
			recoverExpiredJob: async () => null,
			claimJob() { claimStarted.resolve(); return claim.promise; },
			releaseJob: async () => { released += 1; },
			processJob: async () => { processed += 1; },
		},
	});

	await claimStarted.promise;
	const stopped = worker.stop();
	claim.resolve({ _id: "job-1", evaluation: "evaluation-1" });
	await stopped;
	assert.equal(released, 1);
	assert.equal(processed, 0);
});

test("shutdown drains active processing and repeated stop calls are idempotent", async () => {
	const processing = deferred();
	const processingStarted = deferred();
	let claimCount = 0;
	const worker = startEvaluationWorker({
		concurrency: 1,
		dependencies: {
			recoverExpiredJob: async () => null,
			claimJob: async () => {
				claimCount += 1;
				return claimCount === 1 ? { _id: "job-1", evaluation: "evaluation-1" } : null;
			},
			processJob() { processingStarted.resolve(); return processing.promise; },
		},
	});

	await processingStarted.promise;
	const firstStop = worker.stop();
	const secondStop = worker.stop();
	assert.equal(firstStop, secondStop);
	let stopped = false;
	firstStop.then(() => { stopped = true; });
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.equal(stopped, false);
	processing.resolve();
	await firstStop;
	assert.equal(stopped, true);
});

test("shutdown before a later polling tick prevents new claims", async () => {
	let claims = 0;
	const worker = startEvaluationWorker({
		pollIntervalMs: 1000,
		dependencies: {
			recoverExpiredJob: async () => null,
			claimJob: async () => { claims += 1; return null; },
		},
	});
	await waitFor(() => claims > 0);
	await worker.stop();
	const claimsAtStop = claims;
	await new Promise((resolve) => setTimeout(resolve, 20));
	assert.equal(claims, claimsAtStop);
});

test("polling-cycle database failures are logged without an unhandled rejection", async () => {
	const failures = [];
	const worker = startEvaluationWorker({
		logger: { error: (...args) => failures.push(args) },
		dependencies: {
			recoverExpiredJob: async () => { throw new Error("database unavailable"); },
			claimJob: async () => { throw new Error("must not claim after failed recovery"); },
		},
	});

	await waitFor(() => failures.length > 0);
	await worker.stop();
	assert.equal(failures[0][0], "Evaluation worker polling cycle failed");
	assert.equal(failures[0][1].error, "database unavailable");
});

test("worker passes the authenticated evaluation host identity to both provider stages", async (t) => {
	const originalFindById = ProductEvaluation.findById;
	const originalTransition = ProductEvaluation.transitionLifecycle;
	t.after(() => {
		ProductEvaluation.findById = originalFindById;
		ProductEvaluation.transitionLifecycle = originalTransition;
	});

	const hostId = "64b000000000000000000001";
	ProductEvaluation.findById = async () => ({
		_id: "evaluation-1",
		requestedBy: hostId,
		lifecycleStage: "queued",
	});
	ProductEvaluation.transitionLifecycle = async () => ({});
	const generated = deferred();
	let inspectionHost;
	let generationOptions;
	let claimed = false;
	const worker = startEvaluationWorker({
		concurrency: 1,
		dependencies: {
			recoverExpiredJob: async () => null,
			claimJob: async () => {
				if (claimed) return null;
				claimed = true;
				return { _id: "job-1", evaluation: "evaluation-1" };
			},
			inspectRepository: async ({ hostId: value }) => {
				inspectionHost = value;
				return { failed: false };
			},
			generateEvaluation: async (_id, options) => {
				generationOptions = options;
				generated.resolve();
				return { success: true };
			},
		},
	});

	await generated.promise;
	await worker.stop();
	assert.equal(inspectionHost, hostId);
	assert.equal(generationOptions.hostId, hostId);
	assert.equal(generationOptions.leaseOwner, worker.leaseOwner);
});

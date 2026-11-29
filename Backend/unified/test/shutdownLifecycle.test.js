import assert from "node:assert/strict";
import test from "node:test";
import { io as createSocketClient } from "../../../linking/CodeClash/node_modules/socket.io-client/build/esm/index.js";
import { createUnifiedServer } from "../src/appServer.js";
import { startEvaluationWorker } from "../src/modules/productArena/services/evaluationWorker.js";
import { createJwtService } from "../src/security/jwt.js";

const TEST_SECRET = "xK9mQ2vL7pR4wN8sT1uY6zA3bC5dE0fG";
const jwtService = createJwtService(TEST_SECRET);
const USER_ID = "64b000000000000000000001";

function deferred() {
	let resolve;
	const promise = new Promise((complete) => { resolve = complete; });
	return { promise, resolve };
}

async function waitFor(predicate) {
	for (let attempt = 0; attempt < 50; attempt += 1) {
		if (predicate()) return;
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	throw new Error("Timed out waiting for state");
}

function createShutdownTestServer({
	evaluationWorker,
	extraRoutes,
	shutdownTimeoutMs = 5000,
	workerDrainTimeoutMs = 3000,
} = {}) {
	const exitCodes = [];
	const unified = createUnifiedServer({
		config: { corsOrigins: ["http://localhost:5173"] },
		dependencies: {
			mountRoutes: false,
			extraRoutes,
			evaluationWorker,
			shutdownTimeoutMs,
			workerDrainTimeoutMs,
			onExit: (code) => exitCodes.push(code),
			verifyJwt: (token) => jwtService.verify(token),
			UserModel: {
				findById: async (id) => (String(id) === USER_ID ? { _id: USER_ID, username: "host1", role: "host" } : null),
			},
		},
	});
	return { ...unified, exitCodes };
}

test("shutdown: new HTTP requests receive 503 and worker pauses before server.close() finishes", async (t) => {
	const events = [];
	const inFlightStarted = deferred();
	const releaseInFlight = deferred();
	let claims = 0;

	const worker = startEvaluationWorker({
		pollIntervalMs: 1000,
		dependencies: {
			recoverExpiredJob: async () => null,
			claimJob: async () => { claims += 1; return null; },
		},
	});
	const originalPause = worker.pause.bind(worker);
	const originalDrain = worker.drain.bind(worker);
	worker.pause = () => {
		events.push("worker-pause");
		return originalPause();
	};
	worker.drain = async (opts) => {
		events.push("worker-drain-start");
		const res = await originalDrain(opts);
		events.push("worker-drain-end");
		return res;
	};

	const { server, shutDown, exitCodes } = createShutdownTestServer({
		evaluationWorker: worker,
		extraRoutes(app) {
			app.post("/slow-enqueue", async (_req, res) => {
				inFlightStarted.resolve();
				await releaseInFlight.promise;
				events.push("in-flight-http-finished");
				res.status(201).json({ ok: true });
			});
			app.post("/new-job", (_req, res) => {
				res.status(201).json({ ok: true });
			});
		},
	});

	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const url = `http://127.0.0.1:${server.address().port}`;
	t.after(() => {
		releaseInFlight.resolve();
		if (server.listening) server.close();
	});

	// Start an in-flight HTTP request
	const inFlightFetch = fetch(`${url}/slow-enqueue`, { method: "POST" });
	await inFlightStarted.promise;

	// Trigger shutdown while in-flight request is active
	const shutdownPromise = shutDown("SIGTERM");

	// Worker must be paused immediately BEFORE in-flight HTTP finishes
	assert.ok(events.includes("worker-pause"));
	assert.equal(events.includes("worker-drain-start"), false, "Drain must wait for HTTP server close");

	// New HTTP intake must return 503 immediately
	const rejectedRes = await fetch(`${url}/new-job`, { method: "POST" });
	assert.equal(rejectedRes.status, 503);

	const claimsAtPause = claims;
	releaseInFlight.resolve();
	const inFlightRes = await inFlightFetch;
	assert.equal(inFlightRes.status, 201);

	await shutdownPromise;
	assert.deepEqual(exitCodes, [0]);
	assert.equal(claims, claimsAtPause, "No jobs can be claimed after worker.pause()");
	assert.ok(events.indexOf("worker-pause") < events.indexOf("in-flight-http-finished"));
	assert.ok(events.indexOf("in-flight-http-finished") < events.indexOf("worker-drain-start"));
});

test("shutdown: Socket.IO connections are disconnected and new handshakes are rejected", async (t) => {
	const { server, io, shutDown, exitCodes } = createShutdownTestServer();
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const url = `http://127.0.0.1:${server.address().port}`;
	t.after(() => {
		if (server.listening) server.close();
	});

	const token = jwtService.sign(USER_ID, "host");
	const client = createSocketClient(url, {
		auth: { token },
		transports: ["websocket"],
		reconnection: false,
	});
	await new Promise((resolve, reject) => {
		client.once("connect", resolve);
		client.once("connect_error", reject);
	});

	const disconnected = new Promise((resolve) => client.once("disconnect", resolve));
	const shutdownPromise = shutDown("SIGINT");
	await disconnected;
	await shutdownPromise;

	assert.deepEqual(exitCodes, [0]);
	assert.equal(io.engine.clientsCount, 0);
	client.close();
});

test("shutdown: multiple concurrent signals share one idempotent shutdown operation", async () => {
	const { server, shutDown, exitCodes } = createShutdownTestServer();
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

	const p1 = shutDown("SIGTERM");
	const p2 = shutDown("SIGINT");
	const p3 = shutDown("SIGTERM");

	assert.equal(p1, p2);
	assert.equal(p1, p3);
	await p1;
	assert.deepEqual(exitCodes, [0]);
});

test("shutdown: active jobs drain safely and bounded timeout stops stalled drain without leaving polling active", async () => {
	const neverResolves = deferred();
	const processingStarted = deferred();
	let claims = 0;

	const worker = startEvaluationWorker({
		pollIntervalMs: 1000,
		concurrency: 1,
		dependencies: {
			recoverExpiredJob: async () => null,
			claimJob: async () => {
				claims += 1;
				return claims === 1 ? { _id: "job-1", evaluation: "eval-1" } : null;
			},
			processJob() {
				processingStarted.resolve();
				return neverResolves.promise;
			},
		},
	});

	await processingStarted.promise;
	const { server, shutDown, exitCodes } = createShutdownTestServer({
		evaluationWorker: worker,
		shutdownTimeoutMs: 120,
		workerDrainTimeoutMs: 80,
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

	await shutDown("SIGTERM");
	assert.deepEqual(exitCodes, [0]);

	// Verify polling does not resume after bounded drain timeout
	const claimsAfterShutdown = claims;
	await new Promise((resolve) => setTimeout(resolve, 40));
	assert.equal(claims, claimsAfterShutdown);
	neverResolves.resolve();
});

test("shutdown: worker-drain errors do not skip cleanup and exit with code 1", async () => {
	const failingWorker = {
		pause() {},
		async drain() {
			throw new Error("drain failed");
		},
	};
	const { server, shutDown, exitCodes } = createShutdownTestServer({
		evaluationWorker: failingWorker,
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

	await shutDown("SIGTERM");
	assert.equal(server.listening, false);
	assert.deepEqual(exitCodes, [1]);
});

test("shutdown: in-progress polling cycle releases unstarted claim when paused during claim", async () => {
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
	worker.pause();
	claim.resolve({ _id: "job-1", evaluation: "eval-1" });
	await worker.drain();
	assert.equal(released, 1);
	assert.equal(processed, 0);
});

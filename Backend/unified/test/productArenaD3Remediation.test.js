import assert from "node:assert/strict";
import test from "node:test";
import { OpenAiCompatibleProvider } from "../src/modules/productArena/ai/provider.js";
import { GitHubRepositoryClient } from "../src/modules/productArena/repositoryInspection/githubRepositoryClient.js";
import { assertEvaluationUsageAllowed } from "../src/modules/productArena/services/productEvaluationAiService.js";
import { assertHostAiUsageAllowed } from "../src/modules/productArena/services/aiQuotaService.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-key-for-remediation-tests-only-32chars";
process.env.CORS_ORIGINS = "http://localhost:5173";

function mockResponse({ status = 200, contentLength, chunks = [], text, malformedJson = false } = {}) {
	const encoder = new TextEncoder();
	const bodyText = text ?? (malformedJson ? "{bad" : JSON.stringify({ choices: [{ message: { content: "{\"ok\":true}" } }] }));
	const bodyChunks = chunks.length ? chunks : [bodyText];
	const body = new ReadableStream({
		start(controller) {
			for (const chunk of bodyChunks) controller.enqueue(encoder.encode(chunk));
			controller.close();
		},
	});
	return {
		status,
		ok: status >= 200 && status < 300,
		headers: { get: (name) => name.toLowerCase() === "content-length" ? contentLength : null },
		body,
		text: async () => text ?? (malformedJson ? "{bad" : JSON.stringify({ choices: [{ message: { content: "{\"ok\":true}" } }] })),
	};
}

test("provider accepts a normal bounded JSON response", async () => {
	const response = mockResponse();
	const provider = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => response,
	});
	assert.equal(await provider.generate({ prompt: "test", maxResponseBytes: 250000 }), "{\"ok\":true}");
});

test("provider rejects oversized Content-Length before reading JSON", async () => {
	const provider = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => mockResponse({ contentLength: "300000", text: "{}" }),
	});
	await assert.rejects(() => provider.generate({ prompt: "test", maxResponseBytes: 250000 }), /size limit/);
});

test("provider rejects chunked responses without Content-Length", async () => {
	const provider = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => mockResponse({ chunks: ["x".repeat(300000)] }),
	});
	await assert.rejects(() => provider.generate({ prompt: "test", maxResponseBytes: 250000 }), /size limit/);
});

test("provider rejects misleading Content-Length when chunks are oversized", async () => {
	const provider = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => mockResponse({ contentLength: "10", chunks: ["x".repeat(300000)] }),
	});
	await assert.rejects(() => provider.generate({ prompt: "test", maxResponseBytes: 250000 }), /size limit/);
});

test("provider rejects malformed JSON and redirects", async () => {
	const malformed = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => mockResponse({ malformedJson: true }),
	});
	await assert.rejects(() => malformed.generate({ prompt: "test" }), /malformed JSON/);

	const redirect = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => mockResponse({ status: 302 }),
	});
	await assert.rejects(() => redirect.generate({ prompt: "test" }), /redirects are not allowed/);
});

test("evaluation rate limit is MongoDB-backed and authenticated-host scoped", async () => {
	const EvaluationQuota = (await import("../src/modules/productArena/models/EvaluationQuota.js")).default;
	const originalConsume = EvaluationQuota.consume;
	let count = 0;
	EvaluationQuota.consume = async () => (++count <= 20 ? { count } : null);
	try {
	const hostId = "64b000000000000000000099";
		await assertEvaluationUsageAllowed(hostId);
		const limit = 20;
		for (let index = 1; index < limit; index += 1) await assertEvaluationUsageAllowed(hostId);
		await assert.rejects(() => assertEvaluationUsageAllowed(hostId), (error) => error.code === "AI_RATE_LIMIT");
	} finally {
		EvaluationQuota.consume = originalConsume;
	}
});

test("provider handles missing and malformed Content-Length and stream cancellation", async () => {
	const encoder = new TextEncoder();
	let cancelled = false;
	const oversizedStream = new ReadableStream({
		start(controller) {
			controller.enqueue(encoder.encode("x".repeat(300000)));
		},
		cancel() { cancelled = true; },
	});
	const provider = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => ({
			status: 200,
			ok: true,
			headers: { get: (name) => name.toLowerCase() === "content-length" ? "not-a-number" : null },
			body: oversizedStream,
		}),
	});
	await assert.rejects(() => provider.generate({ prompt: "test", maxResponseBytes: 250000 }), /size limit/);
	assert.equal(cancelled, true);

	const successStream = new ReadableStream({
		start(controller) {
			controller.enqueue(encoder.encode(JSON.stringify({ choices: [{ message: { content: "{}" } }] })));
			controller.close();
		},
	});
	const missingLengthProvider = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => ({ status: 200, ok: true, headers: { get: () => null }, body: successStream }),
	});
	assert.equal(await missingLengthProvider.generate({ prompt: "test", maxResponseBytes: 250000 }), "{}");

	const unsuccessfulProvider = new OpenAiCompatibleProvider({
		endpoint: "https://provider.example/v1/chat/completions",
		apiKey: "test-key",
		timeoutMs: 1000,
		fetchImpl: async () => ({ status: 500, ok: false, headers: { get: () => "100" }, body: successStream }),
	});
	await assert.rejects(() => unsuccessfulProvider.generate({ prompt: "test", maxResponseBytes: 250000 }), /unsuccessful response/);
});

test("evaluation quota storage failure fails closed and expires by window", async () => {
	const EvaluationQuota = (await import("../src/modules/productArena/models/EvaluationQuota.js")).default;
	const unique = EvaluationQuota.schema.indexes().find(([keys]) => keys.host === 1 && keys.windowStart === 1);
	assert.equal(unique[1].unique, true);
	const ttl = EvaluationQuota.schema.indexes().find(([keys]) => keys.expiresAt === 1);
	assert.equal(ttl[1].expireAfterSeconds, 0);

	const originalConsume = EvaluationQuota.consume;
	EvaluationQuota.consume = async () => { throw new Error("database unavailable"); };
	try {
		await assert.rejects(
			() => assertEvaluationUsageAllowed("64b000000000000000000099"),
			/quota storage is unavailable/,
		);
	} finally {
		EvaluationQuota.consume = originalConsume;
	}
});

test("shared host quotas reject concurrent requests across operation instances", async (t) => {
	const EvaluationQuota = (await import("../src/modules/productArena/models/EvaluationQuota.js")).default;
	const ChallengeAiQuota = (await import("../src/modules/productArena/models/ChallengeAiQuota.js")).default;
	let evaluationCount = 0;
	let challengeCount = 0;
	const originalEvaluationConsume = EvaluationQuota.consume;
	const originalChallengeConsume = ChallengeAiQuota.consume;
	EvaluationQuota.consume = async () => (++evaluationCount <= 1 ? { count: evaluationCount } : null);
	ChallengeAiQuota.consume = async () => (++challengeCount <= 1 ? { count: challengeCount } : null);
	try {
		const hostId = "64b000000000000000000099";
		const outcomes = await Promise.allSettled([
			assertHostAiUsageAllowed(hostId, "challenge"),
			assertHostAiUsageAllowed(hostId, "challenge"),
		]);
		assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 1);
		assert.equal(outcomes.find((outcome) => outcome.status === "rejected").reason.code, "AI_RATE_LIMIT");
		await assertHostAiUsageAllowed(hostId, "evaluation");
		assert.equal(evaluationCount, 1);
		assert.equal(challengeCount, 2);
	} finally {
		EvaluationQuota.consume = originalEvaluationConsume;
		ChallengeAiQuota.consume = originalChallengeConsume;
	}
});

test("missing host identity is rejected before touching quota storage", async (t) => {
	const EvaluationQuota = (await import("../src/modules/productArena/models/EvaluationQuota.js")).default;
	const originalConsume = EvaluationQuota.consume;
	let called = false;
	EvaluationQuota.consume = async () => { called = true; return { count: 1 }; };
	try {
		await assert.rejects(() => assertEvaluationUsageAllowed(undefined), /authenticated host identity/);
		assert.equal(called, false);
	} finally {
		EvaluationQuota.consume = originalConsume;
	}
});

test("AI provider cancels oversized advertised, redirected, and unsuccessful response bodies", async () => {
	function responseWithOpenBody(status, contentLength) {
		let cancelled = false;
		const body = new ReadableStream({
			start(controller) { controller.enqueue(new TextEncoder().encode("unneeded")); },
			cancel() { cancelled = true; },
		});
		return {
			response: {
				status,
				ok: status >= 200 && status < 300,
				headers: { get: (name) => name.toLowerCase() === "content-length" ? contentLength : null },
				body,
			},
			wasCancelled: () => cancelled,
		};
	}

	for (const [status, contentLength, expected] of [
		[200, "300000", /size limit/],
		[302, null, /redirects are not allowed/],
		[500, null, /unsuccessful response/],
	]) {
		const stub = responseWithOpenBody(status, contentLength);
		const provider = new OpenAiCompatibleProvider({
			endpoint: "https://provider.example/v1/chat/completions",
			apiKey: "test-key",
			timeoutMs: 1000,
			fetchImpl: async () => stub.response,
		});
		await assert.rejects(() => provider.generate({ prompt: "test", maxResponseBytes: 250000 }), expected);
		assert.equal(stub.wasCancelled(), true);
	}
});

test("GitHub client cancels oversized advertised, redirected, and unused error bodies", async () => {
	function responseWithOpenBody(status, contentLength) {
		let cancelled = false;
		const body = new ReadableStream({
			start(controller) { controller.enqueue(new TextEncoder().encode("unneeded")); },
			cancel() { cancelled = true; },
		});
		return {
			response: {
				status,
				ok: status >= 200 && status < 300,
				headers: { get: (name) => name.toLowerCase() === "content-length" ? contentLength : null },
				body,
			},
			wasCancelled: () => cancelled,
		};
	}

	for (const [status, contentLength, expected] of [
		[200, "3000000", "response_too_large"],
		[302, null, "redirect"],
		[404, null, "not_found"],
		[500, null, "github_api_error"],
	]) {
		const stub = responseWithOpenBody(status, contentLength);
		const client = new GitHubRepositoryClient({ fetchImpl: async () => stub.response });
		const response = await client.getRepository("owner", "repo");
		assert.equal(response.error, expected);
		assert.equal(stub.wasCancelled(), true);
	}
});

import crypto from "node:crypto";

export const GITHUB_API_ORIGIN = "https://api.github.com";
export const DEFAULT_INSPECTION_LIMITS = Object.freeze({
	maxTreeEntries: 5000,
	maxFiles: 100,
	maxFileBytes: 200 * 1024,
	maxTotalBytes: 1024 * 1024,
	maxResponseBytes: 2 * 1024 * 1024,
	requestTimeoutMs: 15_000,
});

const OWNER_REPO_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,37}[A-Za-z0-9])?$/;
const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/;

export function parseGitHubRepositoryUrl(value) {
	if (typeof value !== "string" || value.length > 2048) return null;
	let parsed;
	try {
		parsed = new URL(value);
	} catch {
		return null;
	}
	if (
		parsed.protocol !== "https:" ||
		parsed.hostname !== "github.com" ||
		parsed.port ||
		parsed.username ||
		parsed.password ||
		parsed.search ||
		parsed.hash
	) return null;

	const parts = parsed.pathname.split("/").filter(Boolean);
	if (parts.length !== 2) return null;
	const [owner, repositoryWithSuffix] = parts;
	const repository = repositoryWithSuffix.replace(/\/+$/, "");
	if (
		!OWNER_REPO_PATTERN.test(owner) ||
		!OWNER_REPO_PATTERN.test(repository) ||
		repository.endsWith(".git")
	) return null;
	return { owner, repository };
}

export function validateCommitSha(value) {
	if (typeof value !== "string") return null;
	const normalized = value.trim().toLowerCase();
	return COMMIT_SHA_PATTERN.test(normalized) ? normalized : null;
}

function assertOfficialGithubUrl(url) {
	const parsed = new URL(url);
	if (parsed.protocol !== "https:" || parsed.origin !== GITHUB_API_ORIGIN) {
		throw new Error("GitHub API URL is outside the official API origin");
	}
}

function parseContentLength(headers) {
	const raw = headers?.get?.("content-length");
	if (raw === null || raw === undefined || raw === "") return null;
	const trimmed = String(raw).trim();
	if (!/^\d+$/.test(trimmed)) return null;
	const value = Number(trimmed);
	return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

async function cancelResponseBody(response, reason) {
	const body = response?.body;
	if (!body) return;
	try {
		if (typeof body.cancel === "function") {
			await body.cancel(reason);
			return;
		}
		const reader = body.getReader?.();
		if (reader) {
			try { await reader.cancel(reason); } finally { reader.releaseLock?.(); }
		}
	} catch {
		// Cleanup failures must not hide the intended GitHub response error.
	}
}

async function readBoundedGithubBody(response, maxBytes) {
	const contentLength = parseContentLength(response?.headers);
	if (contentLength !== null && contentLength > maxBytes) {
		await cancelResponseBody(response, "GitHub response exceeded size limit");
		return { error: "response_too_large" };
	}
	const reader = response?.body?.getReader?.();
	if (!reader) {
		return { error: "invalid_github_response" };
	}
	const chunks = [];
	let total = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			if (value) {
				total += value.byteLength;
				if (total > maxBytes) {
					await reader.cancel("GitHub response exceeded size limit").catch(() => {});
					return { error: "response_too_large" };
				}
				chunks.push(Buffer.from(value));
			}
		}
	} catch (error) {
		if (error?.name === "AbortError") return { error: "timeout" };
		return { error: "network_error" };
	} finally {
		if (typeof reader.releaseLock === "function") reader.releaseLock();
	}
	return { text: Buffer.concat(chunks, total).toString("utf8") };
}

export class GitHubRepositoryClient {
	constructor({ fetchImpl = globalThis.fetch, limits = DEFAULT_INSPECTION_LIMITS } = {}) {
		if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required");
		this.fetchImpl = fetchImpl;
		this.limits = { ...DEFAULT_INSPECTION_LIMITS, ...limits };
	}

	async request(url, { timeoutMs = this.limits.requestTimeoutMs } = {}) {
		assertOfficialGithubUrl(url);
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), timeoutMs);
		try {
			const response = await this.fetchImpl(url, {
				method: "GET",
				redirect: "manual",
				signal: controller.signal,
				headers: {
					Accept: "application/vnd.github+json",
					"X-GitHub-Api-Version": "2022-11-28",
					"User-Agent": "CODECLASH-Product-Arena",
				},
			});
			if (response.status >= 300 && response.status < 400) {
				await cancelResponseBody(response, "GitHub redirects are not allowed");
				return { status: response.status, error: "redirect" };
			}
			if (response.status === 404) {
				await cancelResponseBody(response, "GitHub error body is not needed");
				return { status: 404, error: "not_found" };
			}
			if (response.status === 403 || response.status === 429) {
				await cancelResponseBody(response, "GitHub error body is not needed");
				const retryAfter = response.headers?.get?.("retry-after");
				return { status: response.status, error: "rate_limited", retryAfter: retryAfter ? Number(retryAfter) : null };
			}
			if (!response.ok) {
				await cancelResponseBody(response, "GitHub error body is not needed");
				return { status: response.status, error: "github_api_error" };
			}
			const bounded = await readBoundedGithubBody(response, this.limits.maxResponseBytes);
			if (bounded.error) return { status: response.status, error: bounded.error };
			try {
				return { status: response.status, data: JSON.parse(bounded.text) };
			} catch {
				return { status: response.status, error: "invalid_github_response" };
			}
		} catch (error) {
			if (error?.name === "AbortError") return { status: 0, error: "timeout" };
			return { status: 0, error: "network_error" };
		} finally {
			clearTimeout(timer);
		}
	}

	buildRepositoryApiUrl(owner, repository, suffix = "") {
		if (!OWNER_REPO_PATTERN.test(owner) || !OWNER_REPO_PATTERN.test(repository)) {
			throw new Error("Invalid GitHub repository identity");
		}
		const encodedOwner = encodeURIComponent(owner);
		const encodedRepository = encodeURIComponent(repository);
		return `${GITHUB_API_ORIGIN}/repos/${encodedOwner}/${encodedRepository}${suffix}`;
	}

	async getRepository(owner, repository) {
		return this.request(this.buildRepositoryApiUrl(owner, repository));
	}

	async getCommit(owner, repository, commitSha) {
		if (!COMMIT_SHA_PATTERN.test(commitSha)) throw new Error("Invalid pinned commit SHA");
		return this.request(this.buildRepositoryApiUrl(owner, repository, `/commits/${commitSha}`));
	}

	async getTree(owner, repository, commitSha) {
		if (!COMMIT_SHA_PATTERN.test(commitSha)) throw new Error("Invalid pinned commit SHA");
		return this.request(this.buildRepositoryApiUrl(owner, repository, `/git/trees/${commitSha}?recursive=1`));
	}

	async getBlob(owner, repository, blobSha) {
		if (!/^[0-9a-f]{40,64}$/i.test(blobSha)) throw new Error("Invalid GitHub blob SHA");
		return this.request(this.buildRepositoryApiUrl(owner, repository, `/git/blobs/${blobSha}`));
	}
}

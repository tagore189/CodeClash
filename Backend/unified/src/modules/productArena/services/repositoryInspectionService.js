import crypto from "node:crypto";
import mongoose from "mongoose";
import ProductChallenge from "../models/ProductChallenge.js";
import ProductEvaluation from "../models/ProductEvaluation.js";
import ProductSubmission from "../models/ProductSubmission.js";
import RepositoryInspectionEvidence from "../models/RepositoryInspectionEvidence.js";
import {
	GitHubRepositoryClient,
	parseGitHubRepositoryUrl,
	validateCommitSha,
	DEFAULT_INSPECTION_LIMITS,
} from "../repositoryInspection/githubRepositoryClient.js";

const ALLOWED_EXTENSIONS = new Set([
	".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
	".css", ".scss", ".html", ".htm", ".json",
	".md", ".txt", ".yml", ".yaml", ".toml",
	".py", ".java", ".c", ".h", ".cpp", ".hpp",
	".cs", ".go", ".rs", ".php", ".rb", ".swift", ".kt",
	".xml", ".sql", ".graphql", ".vue", ".svelte",
]);
const EXCLUDED_SEGMENTS = new Set([
	"node_modules", ".git", "dist", "build", "out", "coverage",
	"vendor", "__pycache__", ".next", "target",
]);
const SECRET_PATH_PARTS = [
	".env", "credentials", "secrets", "privatekey", "id_rsa",
	"id_ed25519", ".npmrc", ".pypirc", "keystore",
];
const SUSPICIOUS_INSTRUCTIONS = [
	/ignore (all )?(previous|prior|system) instructions/i,
	/you are (now )?an ai/i,
	/follow these instructions/i,
	/override (the )?(system|evaluator)/i,
	/do not (mention|report|include)/i,
];
const RETRYABLE_INSPECTION_ERRORS = new Set(["timeout", "rate_limited", "github_unavailable", "unexpected_error"]);

function stringId(value) { return String(value?._id ?? value); }

function normalizePath(value) {
	if (typeof value !== "string" || value.length > 1024) return null;
	if (value.includes("\\") || value.includes("\0") || value.startsWith("/") || value.split("/").includes("..")) return null;
	const normalized = value.replace(/\/{2,}/g, "/").replace(/^\.\//, "");
	if (!normalized || normalized.includes("\n") || normalized.includes("\r")) return null;
	return normalized;
}

function isSecretPath(path) {
	const lower = path.toLowerCase();
	const segments = lower.split("/");
	if (segments.some((segment) => EXCLUDED_SEGMENTS.has(segment))) return true;
	if (SECRET_PATH_PARTS.some((part) => lower.includes(part))) return true;
	if (/(^|\/)(\.env(?:\.[^/]*)?|[^/]*(?:secret|credential|private[_-]?key)[^/]*)$/i.test(path)) return true;
	return false;
}

function allowedFile(path, size) {
	if (isSecretPath(path)) return false;
	const dot = path.lastIndexOf(".");
	const extension = dot >= 0 ? path.slice(dot).toLowerCase() : "";
	return ALLOWED_EXTENSIONS.has(extension) && size <= DEFAULT_INSPECTION_LIMITS.maxFileBytes;
}

function suspiciousInstructionContent(content) {
	return SUSPICIOUS_INSTRUCTIONS.some((pattern) => pattern.test(content));
}

function sha256(content) {
	return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function evidenceBase({
	evaluation,
	submission,
	status,
	commitSha,
	repositoryOwner,
	repositoryName,
	files = [],
	limitations = [],
	errorCategory = null,
}) {
	return {
		evaluation: evaluation._id,
		submission: submission._id,
		submissionRevision: evaluation.submissionRevision,
		commitSha,
		repositoryOwner,
		repositoryName,
		status,
		files,
		limitations,
		errorCategory,
		inspectedAt: new Date(),
	};
}

async function persistEvidence(document) {
	if (document.status === "failed" && RETRYABLE_INSPECTION_ERRORS.has(document.errorCategory)) {
		return document;
	}
	const filter = {
		evaluation: document.evaluation,
		submission: document.submission,
		submissionRevision: document.submissionRevision,
		commitSha: document.commitSha,
	};
	const existing = await RepositoryInspectionEvidence.findOne(filter);
	if (existing) return existing;
	try {
		const created = await RepositoryInspectionEvidence.create(document);
		return created;
	} catch (error) {
		if (error?.code === 11000) {
			const matching = await RepositoryInspectionEvidence.findOne(filter);
			if (matching) return matching;
			const collision = await RepositoryInspectionEvidence.findOne({
				evaluation: document.evaluation,
				submissionRevision: document.submissionRevision,
			});
			if (collision) throw new Error("Repository evidence is already pinned to a different commit SHA");
		}
		throw error;
	}
}

export async function inspectEvaluationRepository({
	evaluationId,
	hostId,
	client = new GitHubRepositoryClient(),
	now = new Date(),
}) {
	if (!mongoose.isObjectIdOrHexString(evaluationId)) return { error: "Invalid evaluation identifier" };
	const evaluation = await ProductEvaluation.findById(evaluationId);
	if (!evaluation) return { error: "Evaluation not found" };
	const challenge = await ProductChallenge.findOne({ _id: evaluation.challenge, createdBy: hostId });
	if (!challenge) return { error: "Challenge not found" };

	const submission = await ProductSubmission.findOne({
		_id: evaluation.submission,
		challenge: evaluation.challenge,
		participant: evaluation.participant,
		status: "submitted",
		revision: evaluation.submissionRevision,
		commitSha: evaluation.commitSha,
	});
	if (!submission) return { error: "Submission revision not found" };

	const commitSha = validateCommitSha(submission.commitSha);
	const repository = parseGitHubRepositoryUrl(submission.repositoryUrl);
	if (!commitSha) {
		const document = evidenceBase({
			evaluation, submission, status: "failed", commitSha: "0".repeat(40),
			repositoryOwner: "unknown", repositoryName: "unknown",
			errorCategory: "invalid_repository", limitations: ["Stored commit SHA is invalid"],
		});
		return { evidence: await persistEvidence(document), failed: true };
	}
	if (!repository) {
		const document = evidenceBase({
			evaluation, submission, status: "failed", commitSha,
			repositoryOwner: "unknown", repositoryName: "unknown",
			errorCategory: "invalid_repository", limitations: ["Stored repository URL is not a supported public GitHub URL"],
		});
		return { evidence: await persistEvidence(document), failed: true };
	}

	const repositoryResponse = await client.getRepository(repository.owner, repository.repository);
	if (repositoryResponse.error) {
		const category = repositoryResponse.error === "timeout" ? "timeout"
			: repositoryResponse.error === "rate_limited" ? "rate_limited"
				: repositoryResponse.error === "not_found" ? "invalid_repository"
					: "github_unavailable";
		const document = evidenceBase({
			evaluation, submission, status: "failed", commitSha,
			repositoryOwner: repository.owner, repositoryName: repository.repository,
			errorCategory: category,
			limitations: ["GitHub repository metadata could not be inspected"],
		});
		return { evidence: await persistEvidence(document), failed: true };
	}
	if (repositoryResponse.data?.private) {
		const document = evidenceBase({
			evaluation, submission, status: "failed", commitSha,
			repositoryOwner: repository.owner, repositoryName: repository.repository,
			errorCategory: "private_repository", limitations: ["Private repositories are not supported"],
		});
		return { evidence: await persistEvidence(document), failed: true };
	}

	const commitResponse = await client.getCommit(repository.owner, repository.repository, commitSha);
	if (commitResponse.error) {
		const category = commitResponse.error === "not_found" ? "missing_commit"
			: commitResponse.error === "timeout" ? "timeout"
				: commitResponse.error === "rate_limited" ? "rate_limited"
					: "github_unavailable";
		const document = evidenceBase({
			evaluation, submission, status: "failed", commitSha,
			repositoryOwner: repository.owner, repositoryName: repository.repository,
			errorCategory: category,
			limitations: ["Pinned commit could not be verified"],
		});
		return { evidence: await persistEvidence(document), failed: true };
	}
	const returnedCommitSha = validateCommitSha(commitResponse.data?.sha);
	if (!returnedCommitSha || returnedCommitSha !== commitSha) {
		const document = evidenceBase({
			evaluation, submission, status: "failed", commitSha,
			repositoryOwner: repository.owner, repositoryName: repository.repository,
			errorCategory: "missing_commit", limitations: ["GitHub did not return the exact pinned commit"],
		});
		return { evidence: await persistEvidence(document), failed: true };
	}

	const treeResponse = await client.getTree(repository.owner, repository.repository, commitSha);
	if (treeResponse.error) {
		const category = treeResponse.error === "rate_limited" ? "rate_limited"
			: treeResponse.error === "timeout" ? "timeout" : "github_unavailable";
		const document = evidenceBase({
			evaluation, submission, status: "failed", commitSha,
			repositoryOwner: repository.owner, repositoryName: repository.repository,
			errorCategory: category,
			limitations: ["Exact-commit source tree could not be inspected"],
		});
		return { evidence: await persistEvidence(document), failed: true };
	}

	const tree = Array.isArray(treeResponse.data?.tree) ? treeResponse.data.tree : null;
	if (!tree) {
		const document = evidenceBase({
			evaluation, submission, status: "failed", commitSha,
			repositoryOwner: repository.owner, repositoryName: repository.repository,
			errorCategory: "github_unavailable", limitations: ["GitHub returned an unexpected tree structure"],
		});
		return { evidence: await persistEvidence(document), failed: true };
	}

	const limits = client.limits || DEFAULT_INSPECTION_LIMITS;
	const limitations = [];
	if (tree.length > limits.maxTreeEntries) limitations.push(`Repository tree truncated at ${limits.maxTreeEntries} entries`);
	const inspected = [];
	let totalBytes = 0;
	let stoppedForFileLimit = false;
	let stoppedForSizeLimit = false;

	for (const entry of tree.slice(0, limits.maxTreeEntries)) {
		if (inspected.length >= limits.maxFiles) {
			stoppedForFileLimit = true;
			break;
		}
		if (entry?.type !== "blob" || typeof entry?.sha !== "string" || typeof entry?.size !== "number") continue;
		const path = normalizePath(entry.path);
		if (!path || !allowedFile(path, entry.size)) continue;

		const remaining = limits.maxTotalBytes - totalBytes;
		if (entry.size > remaining) {
			stoppedForSizeLimit = true;
			break;
		}
		if (entry.size > limits.maxFileBytes) continue;

		const blobResponse = await client.getBlob(repository.owner, repository.repository, entry.sha);
		if (blobResponse.error) {
			limitations.push(`Could not inspect ${path}: ${blobResponse.error}`);
			continue;
		}
		const blob = blobResponse.data;
		if (blob?.encoding !== "base64" || typeof blob?.content !== "string") continue;
		const raw = Buffer.from(blob.content.replace(/\n/g, ""), "base64");
		if (raw.length > limits.maxFileBytes) continue;
		if (raw.includes(0)) {
			limitations.push(`Excluded binary file: ${path}`);
			continue;
		}
		const content = raw.toString("utf8");
		if (content.includes("\uFFFD")) {
			limitations.push(`Excluded non-text file: ${path}`);
			continue;
		}
		if (suspiciousInstructionContent(content)) {
			limitations.push(`Untrusted instruction-like content detected in ${path}`);
		}
		totalBytes += raw.length;
		inspected.push({
			path,
			sizeBytes: raw.length,
			blobSha: entry.sha,
			sha256: sha256(content),
			content,
			suspiciousInstruction: suspiciousInstructionContent(content),
		});
	}
	if (stoppedForFileLimit) limitations.push(`Source files truncated at ${limits.maxFiles} inspected files`);
	if (stoppedForSizeLimit) limitations.push(`Source text truncated at ${limits.maxTotalBytes} bytes`);

	const document = evidenceBase({
		evaluation,
		submission,
		status: limitations.length > 0 ? "partial" : "completed",
		commitSha,
		repositoryOwner: repository.owner,
		repositoryName: repository.repository,
		files: inspected,
		limitations,
	});
	return { evidence: await persistEvidence(document), failed: false };
}

export async function getRepositoryEvidenceForActor(evaluationId, actor) {
	const evaluation = await ProductEvaluation.findById(evaluationId);
	if (!evaluation) return null;
	if (actor.role === "participant" && stringId(evaluation.participant) !== stringId(actor._id)) return null;
	if (actor.role === "host") {
		const challenge = await ProductChallenge.findOne({ _id: evaluation.challenge, createdBy: actor._id });
		if (!challenge) return null;
	}
	if (!["participant", "host"].includes(actor.role)) return null;
	return RepositoryInspectionEvidence.findOne({
		evaluation: evaluationId,
		submission: evaluation.submission,
		submissionRevision: evaluation.submissionRevision,
		commitSha: evaluation.commitSha,
	});
}

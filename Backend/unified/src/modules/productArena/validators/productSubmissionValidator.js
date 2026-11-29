const GITHUB_URL_PATTERN = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/;
const DEPLOYED_URL_PATTERN = /^https:\/\/[A-Za-z0-9_.-]+(?::[0-9]{1,5})?(\/[A-Za-z0-9_.~:/?#\[\]@!$&'()*+,;=%-]*)?$/;
const COMMIT_SHA_PATTERN = /^[0-9a-fA-F]{40}$/;

const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_URL_LENGTH = 2048;

const serverControlledFields = [
	"challenge",
	"participant",
	"status",
	"revision",
	"_id",
	"createdAt",
	"updatedAt",
];

export const submissionContentFields = [
	"repositoryUrl",
	"deployedUrl",
	"commitSha",
	"description",
];

// This is intentionally an allowlist. Services and model update operations use it too,
// so a caller cannot bypass HTTP validation to move a submission or alter review state.
export function pickParticipantEditableFields(body) {
	const source = body && typeof body === "object" && !Array.isArray(body) ? body : {};
	return Object.fromEntries(
		submissionContentFields
			.filter((field) => Object.prototype.hasOwnProperty.call(source, field))
			.map((field) => [field, source[field]]),
	);
}

export function validateSubmissionPayload(body, { allowRevision = false } = {}) {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return "Request body must be an object";
	}

	const keys = Object.keys(body);
	const contentKeys = keys.filter((key) => key !== "revision");
	if (contentKeys.length === 0) {
		return "At least one submission field is required";
	}

	const unknownFields = keys.filter((key) =>
		!submissionContentFields.includes(key) && !(allowRevision && key === "revision"));
	if (unknownFields.length > 0) {
		return `Unsupported submission field: ${unknownFields[0]}`;
	}

	if (allowRevision && (!Number.isSafeInteger(body.revision) || body.revision < 0)) {
		return "revision must be a non-negative safe integer";
	}

	if (body.repositoryUrl !== undefined) {
		if (typeof body.repositoryUrl !== "string" || body.repositoryUrl.length === 0) {
			return "repositoryUrl must be a non-empty string";
		}
		if (body.repositoryUrl.length > MAX_URL_LENGTH) {
			return "repositoryUrl must be at most 2048 characters";
		}
		if (!GITHUB_URL_PATTERN.test(body.repositoryUrl) || body.repositoryUrl.endsWith(".git")) {
			return "repositoryUrl must be a public GitHub repository URL using HTTPS (https://github.com/owner/repo)";
		}
		if (body.repositoryUrl.includes("@")) {
			return "repositoryUrl must not contain embedded credentials";
		}
	}

	if (body.deployedUrl !== undefined) {
		if (typeof body.deployedUrl !== "string" || body.deployedUrl.length === 0) {
			return "deployedUrl must be a non-empty string";
		}
		if (body.deployedUrl.length > MAX_URL_LENGTH) {
			return "deployedUrl must be at most 2048 characters";
		}
		if (!DEPLOYED_URL_PATTERN.test(body.deployedUrl)) {
			return "deployedUrl must be a valid HTTPS URL";
		}
		if (body.deployedUrl.includes("@")) {
			return "deployedUrl must not contain embedded credentials";
		}
	}

	if (body.commitSha !== undefined) {
		if (typeof body.commitSha !== "string" || !COMMIT_SHA_PATTERN.test(body.commitSha)) {
			return "commitSha must be a 40-character hexadecimal Git commit SHA";
		}
		body.commitSha = body.commitSha.toLowerCase();
	}

	if (body.description !== undefined) {
		if (typeof body.description !== "string") {
			return "description must be a string";
		}
		if (body.description.length > MAX_DESCRIPTION_LENGTH) {
			return "description must be at most 2000 characters";
		}
	}

	return null;
}

export function isServerControlledField(field) {
	return serverControlledFields.includes(field);
}

export function stripServerControlledFields(body) {
	return pickParticipantEditableFields(body);
}

export const DEFAULT_SUBMISSION_PAGE_SIZE = 20;
export const MAX_SUBMISSION_PAGE_SIZE = 100;

export function parseSubmissionPagination(query) {
	if (!query || typeof query !== "object" || Array.isArray(query)) {
		return { error: "Invalid pagination parameters" };
	}
	const unsupported = Object.keys(query).find((key) => !["page", "limit"].includes(key));
	if (unsupported) {
		return { error: `Unsupported submission-list parameter: ${unsupported}` };
	}

	function parsePositiveInteger(value, defaultValue, field, maximum = Number.MAX_SAFE_INTEGER) {
		if (value === undefined) return { value: defaultValue };
		if (typeof value !== "string" || !/^[0-9]+$/.test(value)) {
			return { error: `${field} must be a positive integer` };
		}
		const parsed = Number(value);
		if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
			return { error: `${field} must be a positive integer no greater than ${maximum}` };
		}
		return { value: parsed };
	}

	const page = parsePositiveInteger(query.page, 1, "page");
	if (page.error) return page;
	const limit = parsePositiveInteger(
		query.limit,
		DEFAULT_SUBMISSION_PAGE_SIZE,
		"limit",
		MAX_SUBMISSION_PAGE_SIZE,
	);
	if (limit.error) return limit;
	const skip = (page.value - 1) * limit.value;
	if (!Number.isSafeInteger(skip)) {
		return { error: "Requested page is too large" };
	}
	return { page: page.value, limit: limit.value, skip };
}

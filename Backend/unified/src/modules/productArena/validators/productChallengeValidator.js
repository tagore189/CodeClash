export const challengeContentFields = [
	"title",
	"summary",
	"category",
	"difficulty",
	"expectedDurationHours",
	"problemStatement",
	"objectives",
	"requiredFeatures",
	"acceptanceCriteria",
	"constraints",
	"bonusFeatures",
	"allowedTechnologies",
	"preferredTechnologies",
	"rubricWeights",
];

const textLimits = {
	title: 120,
	summary: 280,
	category: 80,
	problemStatement: 20000,
};

const listFields = [
	"objectives",
	"requiredFeatures",
	"acceptanceCriteria",
	"constraints",
	"bonusFeatures",
	"allowedTechnologies",
	"preferredTechnologies",
];

export const DEFAULT_CHALLENGE_PAGE_SIZE = 20;
export const MAX_CHALLENGE_PAGE_SIZE = 100;

export function validateChallengePayload(
	body,
	{ allowEmpty = false, allowRevision = false } = {},
) {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return "Request body must be an object";
	}

	const keys = Object.keys(body);
	const contentKeys = keys.filter((key) => key !== "revision");
	if (!allowEmpty && contentKeys.length === 0) {
		return "At least one challenge field is required";
	}
	const unknownFields = keys.filter((key) =>
		!challengeContentFields.includes(key) && !(allowRevision && key === "revision"));
	if (unknownFields.length > 0) {
		return `Unsupported challenge field: ${unknownFields[0]}`;
	}
	if (allowRevision && (!Number.isSafeInteger(body.revision) || body.revision < 0)) {
		return "revision must be a non-negative safe integer";
	}

	for (const field of ["title", "summary", "category", "problemStatement"]) {
		if (body[field] === undefined) continue;
		if (typeof body[field] !== "string") {
			return `${field} must be a string`;
		}
		if (body[field].length > textLimits[field]) {
			return `${field} must be at most ${textLimits[field]} characters`;
		}
	}

	if (body.difficulty !== undefined &&
		!["Beginner", "Intermediate", "Advanced"].includes(body.difficulty)) {
		return "difficulty must be Beginner, Intermediate, or Advanced";
	}

	if (body.expectedDurationHours !== undefined &&
		(!Number.isInteger(body.expectedDurationHours) ||
			body.expectedDurationHours < 1 ||
			body.expectedDurationHours > 1000)) {
		return "expectedDurationHours must be an integer between 1 and 1000";
	}

	for (const field of listFields) {
		if (body[field] === undefined) continue;
		if (!Array.isArray(body[field]) || body[field].length > 50 ||
			body[field].some((item) => typeof item !== "string" || item.length > 500)) {
			return `${field} must be an array of at most 50 strings, each at most 500 characters`;
		}
	}

	if (body.rubricWeights !== undefined) {
		const weights = body.rubricWeights;
		if (!weights || typeof weights !== "object" || Array.isArray(weights)) {
			return "rubricWeights must be an object of integer weights";
		}
		const entries = Object.entries(weights);
		if (entries.length > 20 || entries.some(([criterion, weight]) =>
			criterion.length === 0 ||
			criterion.length > 80 ||
			criterion.includes(".") ||
			criterion.startsWith("$") ||
			criterion === "__proto__" ||
			!Number.isInteger(weight) ||
			weight < 0 ||
			weight > 100)) {
			return "rubricWeights must contain at most 20 named integer weights from 0 to 100";
		}
	}

	return null;
}

export function parseChallengePagination(query) {
	if (!query || typeof query !== "object" || Array.isArray(query)) {
		return { error: "Invalid pagination parameters" };
	}
	const unsupported = Object.keys(query).find((key) => !["page", "limit"].includes(key));
	if (unsupported) {
		return { error: `Unsupported challenge-list parameter: ${unsupported}` };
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
		DEFAULT_CHALLENGE_PAGE_SIZE,
		"limit",
		MAX_CHALLENGE_PAGE_SIZE,
	);
	if (limit.error) return limit;
	const skip = (page.value - 1) * limit.value;
	if (!Number.isSafeInteger(skip)) {
		return { error: "Requested page is too large" };
	}
	return { page: page.value, limit: limit.value, skip };
}

export function getPublishErrors(challenge) {
	const errors = [];
	for (const field of ["title", "summary", "category", "problemStatement"]) {
		if (typeof challenge[field] !== "string" || challenge[field].trim().length === 0) {
			errors.push(`${field} is required`);
		}
	}
	if (!["Beginner", "Intermediate", "Advanced"].includes(challenge.difficulty)) {
		errors.push("difficulty is required");
	}
	if (!Number.isInteger(challenge.expectedDurationHours) ||
		challenge.expectedDurationHours < 1) {
		errors.push("expectedDurationHours must be a positive integer");
	}
	for (const field of ["objectives", "requiredFeatures", "acceptanceCriteria"]) {
		if (!Array.isArray(challenge[field]) ||
			challenge[field].length === 0 ||
			challenge[field].some((item) => typeof item !== "string" || item.trim().length === 0)) {
			errors.push(`${field} must contain at least one non-empty item`);
		}
	}

	const weights = challenge.rubricWeights instanceof Map
		? Object.fromEntries(challenge.rubricWeights)
		: challenge.rubricWeights;
	const entries = weights && typeof weights === "object" && !Array.isArray(weights)
		? Object.entries(weights)
		: [];
	if (entries.length === 0 ||
		entries.some(([, weight]) => !Number.isInteger(weight) || weight < 0 || weight > 100) ||
		entries.reduce((total, [, weight]) => total + weight, 0) !== 100) {
		errors.push("rubricWeights must contain integer weights totaling exactly 100");
	}
	return errors;
}

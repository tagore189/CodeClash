export const DEFAULT_RUBRIC_VERSION = "d3-v1";

export const DEFAULT_RUBRIC = Object.freeze({
	version: DEFAULT_RUBRIC_VERSION,
	criteria: Object.freeze([
		{ criterionId: "functionality", label: "Functionality and working features", weight: 30 },
		{ criterionId: "requirementCoverage", label: "Challenge requirement coverage", weight: 20 },
		{ criterionId: "uiUxAccessibility", label: "UI/UX and accessibility evidence", weight: 15 },
		{ criterionId: "codeQuality", label: "Code quality and architecture", weight: 15 },
		{ criterionId: "innovation", label: "Innovation and originality", weight: 10 },
		{ criterionId: "securityReliability", label: "Security and reliability", weight: 10 },
	]),
});

const LIMITS = Object.freeze({
	string: 500,
	overallSummary: 2000,
	criterionExplanation: 1500,
	arrayItems: 20,
	stringArrayItem: 500,
	prompt: 300000,
	response: 250000,
});

export function resolveEvaluationRubric(challenge) {
	const weights = challenge?.rubricWeights instanceof Map
		? Object.fromEntries(challenge.rubricWeights)
		: challenge?.rubricWeights?.toObject ? challenge.rubricWeights.toObject()
			: challenge?.rubricWeights && typeof challenge.rubricWeights === "object" ? challenge.rubricWeights
				: null;
	if (!weights) return structuredClone(DEFAULT_RUBRIC);
	const criteria = DEFAULT_RUBRIC.criteria.map((criterion) => ({
		...criterion,
		weight: Number(weights[criterion.criterionId]),
	}));
	if (
		criteria.every((criterion) => Number.isInteger(criterion.weight) && criterion.weight >= 0 && criterion.weight <= 100)
		&& criteria.reduce((sum, criterion) => sum + criterion.weight, 0) === 100
	) {
		return { version: String(challenge.rubricVersion || "challenge-v1").slice(0, 40), criteria };
	}
	return structuredClone(DEFAULT_RUBRIC);
}

export function calculateWeightedScore(rubric, criteria) {
	const scoresById = new Map(criteria.map((criterion) => [criterion.criterionId, criterion.score]));
	let total = 0;
	const calculated = rubric.criteria.map((criterion) => {
		const score = scoresById.get(criterion.criterionId);
		const weightedContribution = Math.round((score * criterion.weight / 100) * 100) / 100;
		total += weightedContribution;
		return { ...criterion, score, weightedContribution };
	});
	return { criteria: calculated, total: Math.round(total * 100) / 100 };
}

function plainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSafeString(value, maxLength) {
	return typeof value === "string" && value.length <= maxLength
		&& !/<\s*(script|iframe|object|embed)|(?:javascript|vbscript)\s*:/i.test(value);
}

function validateStringArray(value, maxItems = LIMITS.arrayItems, maxLength = LIMITS.stringArrayItem) {
	return Array.isArray(value) && value.length <= maxItems
		&& value.every((item) => isSafeString(item, maxLength));
}

export function validateAiEvaluationOutput(raw, { rubric, evidenceRefs }) {
	if (typeof raw !== "string" || raw.length > LIMITS.response) throw new Error("AI evaluation response is too large");
	let value;
	try { value = JSON.parse(raw); } catch { throw new Error("AI evaluation returned invalid JSON"); }
	if (!plainObject(value)) throw new Error("AI evaluation output must be an object");
	const allowedTop = ["schemaVersion", "criteria", "strengths", "weaknesses", "unverifiedRequirements", "securityObservations", "limitations", "overallSummary"];
	if (Object.keys(value).some((key) => !allowedTop.includes(key))) throw new Error("AI evaluation output contains unexpected fields");
	if (value.schemaVersion !== 1) throw new Error("Unsupported AI evaluation schema version");
	if (!Array.isArray(value.criteria) || value.criteria.length !== rubric.criteria.length) throw new Error("AI evaluation must contain every rubric criterion exactly once");
	const authorizedRefs = new Set(evidenceRefs);
	const seen = new Set();
	for (const criterion of value.criteria) {
		if (!plainObject(criterion)) throw new Error("Invalid AI evaluation criterion");
		const allowed = ["criterionId", "score", "explanation", "evidenceRefs", "missingEvidence", "confidence"];
		if (Object.keys(criterion).some((key) => !allowed.includes(key))) throw new Error("AI evaluation criterion contains unexpected fields");
		if (typeof criterion.criterionId !== "string" || seen.has(criterion.criterionId)) throw new Error("Duplicate or unknown AI evaluation criterion");
		seen.add(criterion.criterionId);
		if (!rubric.criteria.some((item) => item.criterionId === criterion.criterionId)) throw new Error("Unknown AI evaluation criterion");
		if (typeof criterion.score !== "number" || !Number.isFinite(criterion.score) || criterion.score < 0 || criterion.score > 100) throw new Error("AI evaluation score is out of range");
		if (!isSafeString(criterion.explanation, LIMITS.criterionExplanation)) throw new Error("Invalid AI evaluation explanation");
		if (!validateStringArray(criterion.evidenceRefs, LIMITS.arrayItems, LIMITS.string) || criterion.evidenceRefs.some((ref) => !authorizedRefs.has(ref))) throw new Error("Invalid AI evaluation evidence reference");
		if (!validateStringArray(criterion.missingEvidence)) throw new Error("Invalid AI evaluation missing evidence");
		if (!["low", "medium", "high"].includes(criterion.confidence)) throw new Error("Invalid AI evaluation confidence");
	}
	for (const key of ["strengths", "weaknesses", "unverifiedRequirements", "securityObservations", "limitations"]) {
		if (!validateStringArray(value[key])) throw new Error(`Invalid AI evaluation ${key}`);
	}
	if (!isSafeString(value.overallSummary, LIMITS.overallSummary)) throw new Error("Invalid AI evaluation summary");
	return value;
}
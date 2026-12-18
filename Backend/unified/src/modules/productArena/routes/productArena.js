import express from "express";
import mongoose from "mongoose";
import { authenticateToken, requireRole } from "../../../middleware/auth.js";
import {
	archiveHostChallenge,
	createDraft,
	getHostDraft,
	getPublishedChallenge,
	listHostChallenges,
	listPublishedChallenges,
	publishHostDraft,
	updateHostDraft,
} from "../services/productChallengeService.js";
import {
	enrollParticipant,
	listParticipantEnrollments,
} from "../services/productEnrollmentService.js";
import {
	createSubmission,
	getMySubmission,
	listChallengeSubmissions,
	updateMySubmission,
} from "../services/productSubmissionService.js";
import { ProductArenaTransactionsUnavailableError } from "../services/productArenaTransaction.js";
import validateChallengeId from "../middleware/validateChallengeId.js";
import {
	parseChallengePagination,
	validateChallengePayload,
} from "../validators/productChallengeValidator.js";
import {
	parseSubmissionPagination,
	validateSubmissionPayload,
	pickParticipantEditableFields,
} from "../validators/productSubmissionValidator.js";
import { validateGenerationRequest, validateImprovementRequest } from "../ai/aiRequestValidator.js";
import {
	acceptAiImprovement,
	generateAiDraft,
	proposeAiImprovement,
} from "../services/productArenaAiService.js";
import { AiProviderError, AiProviderTimeoutError, AiServiceUnavailableError } from "../ai/provider.js";
import { getEvaluationForActor, listChallengeEvaluationsForHost, publicEvaluationView, requestEvaluation } from "../services/productEvaluationService.js";
import { getRepositoryEvidenceForActor } from "../services/repositoryInspectionService.js";
import { createRateLimiter, authenticatedUserKey } from "../../../middleware/rateLimit.js";
import {
	finalizeEvaluation,
	getAiAssessmentForActor,
	submitHostReview,
} from "../services/productEvaluationAiService.js";
import { logSafeError } from "../../../middleware/safeErrors.js";

const router = express.Router();
const requireHost = [authenticateToken, requireRole("host")];
const requireParticipant = [authenticateToken, requireRole("participant")];
const productMutationLimiter = createRateLimiter({
	name: "product-arena-mutation-user",
	windowMs: 60000,
	limit: 60,
	keyGenerator: authenticatedUserKey,
});
const participantSubmissionLimiter = createRateLimiter({
	name: "product-arena-submission-user",
	windowMs: 60000,
	limit: 30,
	keyGenerator: authenticatedUserKey,
});
const aiGenerationLimiter = createRateLimiter({
	name: "product-arena-ai-generation-user",
	windowMs: 3600000,
	limit: 10,
	keyGenerator: authenticatedUserKey,
});
const aiImprovementLimiter = createRateLimiter({
	name: "product-arena-ai-improvement-user",
	windowMs: 3600000,
	limit: 20,
	keyGenerator: authenticatedUserKey,
});
const evaluationRequestLimiter = createRateLimiter({
	name: "product-arena-evaluation-user",
	windowMs: 3600000,
	limit: 20,
	keyGenerator: authenticatedUserKey,
});
const repositoryInspectionLimiter = createRateLimiter({
	name: "product-arena-repository-inspection-user",
	windowMs: 3600000,
	limit: 5,
	keyGenerator: authenticatedUserKey,
});

function respondWithError(res, error) {
	logSafeError(res.req, error, "product_arena_request_failed");
	const requestId = res.locals?.requestId;
	if (error instanceof AiServiceUnavailableError) return res.status(503).json({ success: false, message: "AI service is temporarily unavailable", requestId });
	if (error instanceof AiProviderTimeoutError) return res.status(504).json({ success: false, message: "AI provider request timed out", requestId });
	if (error instanceof AiProviderError) return res.status(502).json({ success: false, message: "AI provider request failed", requestId });
	if (error?.code === "AI_RATE_LIMIT") return res.status(429).json({ success: false, message: "AI request limit reached", requestId });
	if (error?.code === "AI_QUOTA_UNAVAILABLE") return res.status(503).json({ success: false, message: "AI service is temporarily unavailable", requestId });
	if (error?.code === 11000) {
		return res.status(409).json({ success: false, message: "Already enrolled in this challenge", requestId });
	}
	if (error instanceof ProductArenaTransactionsUnavailableError) {
		return res.status(503).json({ success: false, message: "This operation is temporarily unavailable", requestId });
	}
	if (error?.name === "ValidationError" || error?.name === "CastError") {
		return res.status(400).json({ success: false, message: "Invalid Product Arena data", requestId });
	}
	return res.status(500).json({ success: false, message: "Product Arena request failed", requestId });
}

function validateAiBody(validator) {
	return (req, res, next) => {
		const error = validator(req.body);
		return error ? res.status(400).json({ success: false, message: error }) : next();
	};
}

function validateBody(options = {}) {
	return (req, res, next) => {
		const error = validateChallengePayload(req.body, options);
		if (error) {
			return res.status(400).json({ success: false, message: error });
		}
		return next();
	};
}

function validateObjectIdParam(name, label) {
	return (req, res, next) => mongoose.isObjectIdOrHexString(req.params?.[name])
		? next()
		: res.status(400).json({ success: false, message: `Invalid ${label} identifier` });
}

router.get("/challenges", async (req, res) => {
	const pagination = parseChallengePagination(req.query);
	if (pagination.error) {
		return res.status(400).json({ success: false, message: pagination.error });
	}
	try {
		const result = await listPublishedChallenges(pagination);
		return res.json({
			success: true,
			data: result.challenges,
			pagination: result.pagination,
		});
	} catch (error) {
		return respondWithError(res, error);
	}
});

router.get("/challenges/mine", ...requireHost, async (req, res) => {
	try {
		const challenges = await listHostChallenges(req.user._id);
		return res.json({ success: true, data: challenges });
	} catch (error) {
		return respondWithError(res, error);
	}
});

router.get(
	"/challenges/mine/:id",
	...requireHost,
	validateChallengeId,
	async (req, res) => {
		try {
			const challenge = await getHostDraft(req.params.id, req.user._id);
			if (!challenge) {
				return res.status(404).json({ success: false, message: "Draft not found" });
			}
			return res.json({ success: true, data: challenge });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.get("/enrollments/mine", ...requireParticipant, async (req, res) => {
	try {
		const enrollments = await listParticipantEnrollments(req.user._id);
		return res.json({ success: true, data: enrollments });
	} catch (error) {
		return respondWithError(res, error);
	}
});

router.post("/challenges", ...requireHost, productMutationLimiter, validateBody(), async (req, res) => {
	try {
		const challenge = await createDraft(req.user._id, req.body);
		return res.status(201).json({ success: true, data: challenge });
	} catch (error) {
		return respondWithError(res, error);
	}
});

router.post("/ai/challenges/generate", ...requireHost, aiGenerationLimiter, validateAiBody(validateGenerationRequest), async (req, res) => {
	try {
		const challenge = await generateAiDraft(req.user._id, req.body);
		return res.status(201).json({ success: true, data: challenge });
	} catch (error) { return respondWithError(res, error); }
});

router.post("/ai/challenges/:id/improve", ...requireHost, aiImprovementLimiter, validateChallengeId, validateAiBody(validateImprovementRequest), async (req, res) => {
	try {
		const proposal = await proposeAiImprovement(req.params.id, req.user._id, req.body);
		if (!proposal) return res.status(404).json({ success: false, message: "Draft not found" });
		return res.json({ success: true, data: proposal });
	} catch (error) { return respondWithError(res, error); }
});

router.post("/ai/challenges/:id/improvements/:proposalId/accept", ...requireHost, productMutationLimiter, validateChallengeId, async (req, res) => {
	if (!req.body || Object.keys(req.body).length !== 1 || !Number.isSafeInteger(req.body.revision) || req.body.revision < 0) return res.status(400).json({ success: false, message: "revision must be a non-negative safe integer" });
	try {
		const result = await acceptAiImprovement(req.params.id, req.user._id, req.params.proposalId, req.body.revision);
		if (result.invalidProposal) return res.status(400).json({ success: false, message: "AI improvement proposal is invalid or expired" });
		if (result.conflict) return res.status(409).json({ success: false, message: "Draft changed after this AI preview. Reload and request a new improvement." });
		if (result.notFound) return res.status(404).json({ success: false, message: "Draft not found" });
		return res.json({ success: true, data: result.challenge });
	} catch (error) { return respondWithError(res, error); }
});

router.put(
	"/challenges/:id",
	...requireHost,
	productMutationLimiter,
	validateChallengeId,
	validateBody({ allowRevision: true }),
	async (req, res) => {
		try {
			const { revision, ...content } = req.body;
			const result = await updateHostDraft(req.params.id, req.user._id, revision, content);
			if (result.conflict) {
				return res.status(409).json({
					success: false,
					message: "Draft changed or is no longer editable. Reload it before saving.",
				});
			}
			if (result.notFound) {
				return res.status(404).json({ success: false, message: "Draft not found" });
			}
			return res.json({ success: true, data: result.challenge });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.post(
	"/challenges/:id/publish",
	...requireHost,
	productMutationLimiter,
	validateChallengeId,
	async (req, res) => {
		if (Object.keys(req.body || {}).length > 0) {
			return res.status(400).json({ success: false, message: "Publishing does not accept a request body" });
		}
		try {
			const { challenge, errors, conflict } = await publishHostDraft(req.params.id, req.user._id);
			if (errors.length > 0) {
				return res.status(422).json({
					success: false,
					message: "Challenge is incomplete",
					errors,
				});
			}
			if (conflict) {
				return res.status(409).json({
					success: false,
					message: "Draft changed while publishing. Reload and validate it again.",
				});
			}
			if (!challenge) {
				return res.status(404).json({ success: false, message: "Draft not found" });
			}
			return res.json({ success: true, data: challenge });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.post(
	"/challenges/:id/archive",
	...requireHost,
	productMutationLimiter,
	validateChallengeId,
	async (req, res) => {
		if (Object.keys(req.body || {}).length > 0) {
			return res.status(400).json({ success: false, message: "Archiving does not accept a request body" });
		}
		try {
			const challenge = await archiveHostChallenge(req.params.id, req.user._id);
			if (!challenge) {
				return res.status(404).json({ success: false, message: "Challenge not found" });
			}
			return res.json({ success: true, data: challenge });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.post(
	"/challenges/:id/enroll",
	...requireParticipant,
	productMutationLimiter,
	validateChallengeId,
	async (req, res) => {
		if (Object.keys(req.body || {}).length > 0) {
			return res.status(400).json({ success: false, message: "Enrollment does not accept a request body" });
		}
		try {
			const enrollment = await enrollParticipant(req.params.id, req.user._id);
			if (!enrollment) {
				return res.status(404).json({ success: false, message: "Published challenge not found" });
			}
			return res.status(201).json({ success: true, data: enrollment });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.post(
	"/challenges/:id/submissions",
	...requireParticipant,
	participantSubmissionLimiter,
	validateChallengeId,
	async (req, res) => {
		const error = validateSubmissionPayload(req.body);
		if (error) {
			return res.status(400).json({ success: false, message: error });
		}
		const sanitized = pickParticipantEditableFields(req.body);
		try {
			const { submission, error: serviceError, conflict } = await createSubmission(
				req.params.id,
				req.user._id,
				sanitized,
			);
			if (serviceError) {
				const status = conflict
					? 409
					: serviceError === "Published challenge not found" ? 404
						: serviceError.includes("deadline") ? 422 : 400;
				return res.status(status).json({ success: false, message: serviceError });
			}
			return res.status(201).json({ success: true, data: submission });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.post(
	"/challenges/:challengeId/submissions/:submissionId/evaluations",
	...requireHost,
	evaluationRequestLimiter,
	validateObjectIdParam("challengeId", "challenge"),
	validateObjectIdParam("submissionId", "submission"),
	async (req, res) => {
		if (Object.keys(req.body || {}).length > 0) return res.status(400).json({ success: false, message: "Evaluation requests do not accept a request body" });
		try {
			const result = await requestEvaluation({ challengeId: req.params.challengeId, submissionId: req.params.submissionId, hostId: req.user._id });
			if (result.error) return res.status(404).json({ success: false, message: result.error });
			return res.status(result.created ? 201 : 200).json({ success: true, data: publicEvaluationView(result.evaluation) });
		} catch (error) { return respondWithError(res, error); }
	},
);

router.get(
	"/evaluations/:evaluationId",
	authenticateToken,
	validateObjectIdParam("evaluationId", "evaluation"),
	async (req, res) => {
		try {
			const evaluation = await getEvaluationForActor(req.params.evaluationId, req.user);
			if (!evaluation) return res.status(404).json({ success: false, message: "Evaluation not found" });
			return res.json({ success: true, data: publicEvaluationView(evaluation) });
		} catch (error) { return respondWithError(res, error); }
	},
);

router.post(
	"/evaluations/:evaluationId/repository-inspection",
	...requireHost,
	repositoryInspectionLimiter,
	validateObjectIdParam("evaluationId", "evaluation"),
	async (req, res) => {
		if (Object.keys(req.body || {}).length > 0) {
			return res.status(400).json({ success: false, message: "Repository inspection requests do not accept a request body" });
		}
		try {
			const evaluation = await getEvaluationForActor(req.params.evaluationId, req.user);
			if (!evaluation) return res.status(404).json({ success: false, message: "Evaluation not found" });
			return res.status(202).json({
				success: true,
				data: publicEvaluationView(evaluation),
				message: "Repository inspection is managed by the background worker",
			});
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.get(
	"/evaluations/:evaluationId/repository-evidence",
	authenticateToken,
	validateObjectIdParam("evaluationId", "evaluation"),
	async (req, res) => {
		try {
			const evidence = await getRepositoryEvidenceForActor(req.params.evaluationId, req.user);
			if (!evidence) return res.status(404).json({ success: false, message: "Repository evidence not found" });
			return res.json({ success: true, data: evidence });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.post(
	"/evaluations/:evaluationId/evaluate",
	...requireHost,
	evaluationRequestLimiter,
	validateObjectIdParam("evaluationId", "evaluation"),
	async (req, res) => {
		if (Object.keys(req.body || {}).length > 0) return res.status(400).json({ success: false, message: "AI evaluation requests do not accept a request body" });
		try {
			const evaluation = await getEvaluationForActor(req.params.evaluationId, req.user);
			if (!evaluation) return res.status(404).json({ success: false, message: "Evaluation not found" });
			return res.status(202).json({
				success: true,
				data: publicEvaluationView(evaluation),
				message: "Evaluation processing is managed by the background worker",
			});
		} catch (error) { return respondWithError(res, error); }
	},
);

router.post(
	"/evaluations/:evaluationId/ai-assessment",
	...requireHost,
	evaluationRequestLimiter,
	validateObjectIdParam("evaluationId", "evaluation"),
	async (req, res) => {
		if (Object.keys(req.body || {}).length > 0) return res.status(400).json({ success: false, message: "AI evaluation requests do not accept a request body" });
		try {
			const evaluation = await getEvaluationForActor(req.params.evaluationId, req.user);
			if (!evaluation) return res.status(404).json({ success: false, message: "Evaluation not found" });
			return res.status(202).json({
				success: true,
				data: publicEvaluationView(evaluation),
				message: "Evaluation processing is managed by the background worker",
			});
		} catch (error) { return respondWithError(res, error); }
	},
);

router.get(
	"/evaluations/:evaluationId/assessment",
	authenticateToken,
	validateObjectIdParam("evaluationId", "evaluation"),
	async (req, res) => {
		try {
			const assessment = await getAiAssessmentForActor(req.params.evaluationId, req.user);
			if (!assessment) return res.status(404).json({ success: false, message: "Evaluation assessment not found" });
			return res.json({ success: true, data: assessment });
		} catch (error) { return respondWithError(res, error); }
	},
);

router.put(
	"/evaluations/:evaluationId/review",
	...requireHost,
	productMutationLimiter,
	validateObjectIdParam("evaluationId", "evaluation"),
	async (req, res) => {
		const body = req.body || {};
		if (!Object.prototype.hasOwnProperty.call(body, "criterionScores")
			|| Object.keys(body).some((key) => !["criterionScores", "feedback"].includes(key))
			|| (body.feedback !== undefined && typeof body.feedback !== "string")) {
			return res.status(400).json({ success: false, message: "Invalid host review" });
		}
		try {
			const result = await submitHostReview(req.params.evaluationId, req.user._id, body);
			if (result.error) {
				const status = /Invalid|Unknown/.test(result.error) ? 400 : 404;
				return res.status(status).json({ success: false, message: status === 400 ? result.error : "Evaluation not found" });
			}
			if (result.conflict) return res.status(409).json({ success: false, message: "Evaluation is already finalized" });
			return res.json({ success: true, data: result.evaluation });
		} catch (error) { return respondWithError(res, error); }
	},
);

router.post(
	"/evaluations/:evaluationId/finalize",
	...requireHost,
	productMutationLimiter,
	validateObjectIdParam("evaluationId", "evaluation"),
	async (req, res) => {
		const body = req.body || {};
		if (!Object.prototype.hasOwnProperty.call(body, "criterionScores")
			|| body.confirmation !== true
			|| Object.keys(body).some((key) => !["criterionScores", "feedback", "confirmation"].includes(key))) {
			return res.status(400).json({ success: false, message: "Finalization requires confirmation and adjusted criterion scores" });
		}
		try {
			const result = await finalizeEvaluation(req.params.evaluationId, req.user._id, body);
			if (result.error) {
				const status = /Invalid|confirmation|available/.test(result.error) ? 400 : 404;
				return res.status(status).json({ success: false, message: status === 400 ? result.error : "Evaluation not found" });
			}
			if (result.conflict) return res.status(409).json({ success: false, message: "Evaluation is already finalized" });
			return res.json({ success: true, data: result.result });
		} catch (error) { return respondWithError(res, error); }
	},
);

router.get(
	"/challenges/:id/submissions/mine",
	...requireParticipant,
	validateChallengeId,
	async (req, res) => {
		try {
			const submission = await getMySubmission(req.params.id, req.user._id);
			if (!submission) {
				return res.status(404).json({ success: false, message: "Submission not found" });
			}
			return res.json({ success: true, data: submission });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.put(
	"/challenges/:id/submissions/mine",
	...requireParticipant,
	participantSubmissionLimiter,
	validateChallengeId,
	async (req, res) => {
		const error = validateSubmissionPayload(req.body, { allowRevision: true });
		if (error) {
			return res.status(400).json({ success: false, message: error });
		}
		const { revision } = req.body;
		const sanitized = pickParticipantEditableFields(req.body);
		try {
			const { submission, error: serviceError, conflict, notFound } = await updateMySubmission(
				req.params.id,
				req.user._id,
				revision,
				sanitized,
			);
			if (serviceError) {
				const status = conflict
					? 409
					: serviceError === "Published challenge not found" ? 404
						: serviceError.includes("deadline") ? 422 : 400;
				return res.status(status).json({ success: false, message: serviceError });
			}
			if (notFound) {
				return res.status(404).json({ success: false, message: "Submission not found" });
			}
			if (conflict) {
				return res.status(409).json({
					success: false,
					message: "Submission changed or is no longer editable. Reload it before saving.",
				});
			}
			return res.json({ success: true, data: submission });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.get(
	"/challenges/:id/submissions",
	...requireHost,
	validateChallengeId,
	async (req, res) => {
		const pagination = parseSubmissionPagination(req.query);
		if (pagination.error) {
			return res.status(400).json({ success: false, message: pagination.error });
		}
		try {
			const { submissions, pagination: meta, error: serviceError } = await listChallengeSubmissions(
				req.params.id,
				req.user._id,
				pagination,
			);
			if (serviceError) {
				return res.status(404).json({ success: false, message: serviceError });
			}
			return res.json({ success: true, data: submissions, pagination: meta });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.get(
	"/challenges/:id/evaluations",
	...requireHost,
	validateChallengeId,
	async (req, res) => {
		try {
			const evaluations = await listChallengeEvaluationsForHost(req.params.id, req.user._id);
			if (!evaluations) return res.status(404).json({ success: false, message: "Challenge not found" });
			return res.json({ success: true, data: evaluations });
		} catch (error) {
			return respondWithError(res, error);
		}
	},
);

router.get("/challenges/:id", validateChallengeId, async (req, res) => {
	try {
		const challenge = await getPublishedChallenge(req.params.id);
		if (!challenge) {
			return res.status(404).json({ success: false, message: "Published challenge not found" });
		}
		return res.json({ success: true, data: challenge });
	} catch (error) {
		return respondWithError(res, error);
	}
});

export default router;

import mongoose from "mongoose";
import { getConfig } from "../../../config.js";
import ChallengeAiQuota from "../models/ChallengeAiQuota.js";
import EvaluationQuota from "../models/EvaluationQuota.js";

const QUOTAS = Object.freeze({
	challenge: { model: ChallengeAiQuota, configKey: "maxRequestsPerHour" },
	evaluation: { model: EvaluationQuota, configKey: "maxEvaluationRequestsPerHour" },
});

export function requireHostIdentity(hostId) {
	if (!mongoose.isObjectIdOrHexString(hostId)) {
		throw new Error("AI execution requires an authenticated host identity");
	}
}

export async function assertHostAiUsageAllowed(hostId, category, now = new Date()) {
	requireHostIdentity(hostId);
	const quota = QUOTAS[category];
	if (!quota) throw new Error("Unknown AI quota category");

	const config = getConfig().productArenaAi;
	const limit = config[quota.configKey];
	const windowStart = new Date(now);
	windowStart.setUTCMinutes(0, 0, 0);
	const expiresAt = new Date(windowStart.getTime() + 60 * 60 * 1000);
	let consumed;
	try {
		consumed = await quota.model.consume({ host: hostId, windowStart, expiresAt, limit });
	} catch {
		const unavailable = new Error("AI quota storage is unavailable");
		unavailable.code = "AI_QUOTA_UNAVAILABLE";
		throw unavailable;
	}
	if (!consumed) {
		const error = new Error("AI request limit reached. Try again later.");
		error.code = "AI_RATE_LIMIT";
		throw error;
	}
}

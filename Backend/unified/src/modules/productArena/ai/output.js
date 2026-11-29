import {
  challengeContentFields,
  getPublishErrors,
  validateChallengePayload,
} from "../validators/productChallengeValidator.js";

const MAX_AI_RESPONSE_CHARS = 50000;

export function parseAiChallengeOutput(raw) {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_AI_RESPONSE_CHARS) {
    throw new Error("AI returned an invalid or oversized response");
  }
  let candidate;
  try { candidate = JSON.parse(raw); } catch { throw new Error("AI returned malformed JSON"); }
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new Error("AI output must be a JSON object");
  }
  const keys = Object.keys(candidate);
  const unsupported = keys.find((key) => !challengeContentFields.includes(key));
  if (unsupported) throw new Error(`AI output contains unsupported field: ${unsupported}`);
  const missing = challengeContentFields.filter((field) => !(field in candidate));
  if (missing.length) throw new Error(`AI output is missing required field: ${missing[0]}`);
  const validationError = validateChallengePayload(candidate);
  if (validationError) throw new Error(`AI output is invalid: ${validationError}`);
  const publishErrors = getPublishErrors(candidate);
  if (publishErrors.length) throw new Error(`AI output is incomplete: ${publishErrors.join("; ")}`);
  return Object.fromEntries(challengeContentFields.map((field) => [field, candidate[field]]));
}

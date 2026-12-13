import axios from "axios";
import API_BASES from "./apiConfig.js";
import { legacyAuthHeaders } from "./apiConfig.js";
import { getFeatureConfig } from "../featureConfig.js";
import { csrfHeadersSync } from "./csrf.js";
axios.defaults.withCredentials = true;

const endpoint = `${API_BASES.unified}/product-arena`;

function requireProductArenaEnabled() {
  const config = getFeatureConfig();
  if (!config.resolved || !config.productArenaEnabled) {
    throw new Error("Product Arena is unavailable");
  }
}

function authenticatedConfig(options = {}) {
  return {
    ...(options.signal ? { signal: options.signal } : {}),
    headers: { ...csrfHeadersSync(), ...legacyAuthHeaders() },
  };
}

export async function getProductChallenges() {
  requireProductArenaEnabled();
  const response = await axios.get(`${endpoint}/challenges`);
  return response.data.data;
}

export async function getProductChallenge(id) {
  requireProductArenaEnabled();
  const response = await axios.get(`${endpoint}/challenges/${id}`);
  return response.data.data;
}

export async function getMyProductEnrollments() {
  requireProductArenaEnabled();
  const response = await axios.get(`${endpoint}/enrollments/mine`, authenticatedConfig());
  return response.data.data;
}

export async function enrollInProductChallenge(id) {
  requireProductArenaEnabled();
  const response = await axios.post(
    `${endpoint}/challenges/${id}/enroll`,
    {},
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function getMyProductChallenges(options = {}) {
  requireProductArenaEnabled();
  const response = await axios.get(`${endpoint}/challenges/mine`, authenticatedConfig(options));
  return response.data.data;
}

export async function getMyProductDraft(id) {
  requireProductArenaEnabled();
  const response = await axios.get(
    `${endpoint}/challenges/mine/${id}`,
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function saveProductDraft(content, id, revision) {
  requireProductArenaEnabled();
  const response = id
    ? await axios.put(
      `${endpoint}/challenges/${id}`,
      { ...content, revision },
      authenticatedConfig(),
    )
    : await axios.post(`${endpoint}/challenges`, content, authenticatedConfig());
  return response.data.data;
}

export async function publishProductChallenge(id) {
  requireProductArenaEnabled();
  const response = await axios.post(
    `${endpoint}/challenges/${id}/publish`,
    {},
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function archiveProductChallenge(id) {
  requireProductArenaEnabled();
  const response = await axios.post(
    `${endpoint}/challenges/${id}/archive`,
    {},
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function generateAiProductChallenge(request) {
  requireProductArenaEnabled();
  const response = await axios.post(`${endpoint}/ai/challenges/generate`, request, authenticatedConfig());
  return response.data.data;
}

export async function improveAiProductChallenge(id, instructions) {
  requireProductArenaEnabled();
  const response = await axios.post(`${endpoint}/ai/challenges/${id}/improve`, { instructions }, authenticatedConfig());
  return response.data.data;
}

export async function acceptAiProductImprovement(id, proposalId, revision) {
  requireProductArenaEnabled();
  const response = await axios.post(
    `${endpoint}/ai/challenges/${id}/improvements/${proposalId}/accept`,
    { revision },
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function createProductSubmission(challengeId, submission) {
  requireProductArenaEnabled();
  const response = await axios.post(
    `${endpoint}/challenges/${challengeId}/submissions`,
    submission,
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function getMyProductSubmission(challengeId) {
  requireProductArenaEnabled();
  const response = await axios.get(
    `${endpoint}/challenges/${challengeId}/submissions/mine`,
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function updateMyProductSubmission(challengeId, submission, revision) {
  requireProductArenaEnabled();
  const response = await axios.put(
    `${endpoint}/challenges/${challengeId}/submissions/mine`,
    { ...submission, revision },
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function getChallengeSubmissions(challengeId, page, limit, options = {}) {
  requireProductArenaEnabled();
  const response = await axios.get(
    `${endpoint}/challenges/${challengeId}/submissions`,
    { ...authenticatedConfig(options), params: { page, limit } },
  );
  return response.data;
}

export async function getChallengeEvaluations(challengeId, options = {}) {
  requireProductArenaEnabled();
  const response = await axios.get(
    `${endpoint}/challenges/${challengeId}/evaluations`,
    authenticatedConfig(options),
  );
  return response.data.data;
}

export async function requestProductEvaluation(challengeId, submissionId, options = {}) {
  requireProductArenaEnabled();
  const response = await axios.post(
    `${endpoint}/challenges/${challengeId}/submissions/${submissionId}/evaluations`,
    {},
    authenticatedConfig(options),
  );
  return response.data.data;
}

export async function getProductEvaluation(evaluationId) {
  requireProductArenaEnabled();
  const response = await axios.get(`${endpoint}/evaluations/${evaluationId}`, authenticatedConfig());
  return response.data.data;
}

export async function getRepositoryInspection(evaluationId) {
  requireProductArenaEnabled();
  const response = await axios.get(`${endpoint}/evaluations/${evaluationId}/repository-evidence`, authenticatedConfig());
  return response.data.data;
}

export async function startRepositoryInspection(evaluationId) {
  requireProductArenaEnabled();
  const response = await axios.post(
    `${endpoint}/evaluations/${evaluationId}/repository-inspection`,
    {},
    authenticatedConfig(),
  );
  return response.data;
}

export async function requestAiProductEvaluation(evaluationId) {
  requireProductArenaEnabled();
  const response = await axios.post(`${endpoint}/evaluations/${evaluationId}/ai-assessment`, {}, authenticatedConfig());
  return response.data.data;
}

export async function getAiProductEvaluation(evaluationId, options = {}) {
  requireProductArenaEnabled();
  const response = await axios.get(`${endpoint}/evaluations/${evaluationId}/assessment`, authenticatedConfig(options));
  return response.data.data;
}

export async function submitProductEvaluationReview(evaluationId, criterionScores, feedback) {
  requireProductArenaEnabled();
  const response = await axios.put(
    `${endpoint}/evaluations/${evaluationId}/review`,
    { criterionScores, feedback },
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function finalizeProductEvaluation(evaluationId, criterionScores, feedback) {
  requireProductArenaEnabled();
  const response = await axios.post(
    `${endpoint}/evaluations/${evaluationId}/finalize`,
    { criterionScores, feedback, confirmation: true },
    authenticatedConfig(),
  );
  return response.data.data;
}

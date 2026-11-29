import axios from "axios";
import API_BASES from "./apiConfig";

const endpoint = `${API_BASES.unified}/product-arena`;

function authenticatedConfig(options = {}) {
  const token = localStorage.getItem("token");
  return {
    ...(options.signal ? { signal: options.signal } : {}),
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  };
}

export async function getProductChallenges() {
  const response = await axios.get(`${endpoint}/challenges`);
  return response.data.data;
}

export async function getProductChallenge(id) {
  const response = await axios.get(`${endpoint}/challenges/${id}`);
  return response.data.data;
}

export async function getMyProductEnrollments() {
  const response = await axios.get(`${endpoint}/enrollments/mine`, authenticatedConfig());
  return response.data.data;
}

export async function enrollInProductChallenge(id) {
  const response = await axios.post(
    `${endpoint}/challenges/${id}/enroll`,
    {},
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function getMyProductChallenges(options = {}) {
  const response = await axios.get(`${endpoint}/challenges/mine`, authenticatedConfig(options));
  return response.data.data;
}

export async function getMyProductDraft(id) {
  const response = await axios.get(
    `${endpoint}/challenges/mine/${id}`,
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function saveProductDraft(content, id, revision) {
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
  const response = await axios.post(
    `${endpoint}/challenges/${id}/publish`,
    {},
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function archiveProductChallenge(id) {
  const response = await axios.post(
    `${endpoint}/challenges/${id}/archive`,
    {},
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function generateAiProductChallenge(request) {
  const response = await axios.post(`${endpoint}/ai/challenges/generate`, request, authenticatedConfig());
  return response.data.data;
}

export async function improveAiProductChallenge(id, instructions) {
  const response = await axios.post(`${endpoint}/ai/challenges/${id}/improve`, { instructions }, authenticatedConfig());
  return response.data.data;
}

export async function acceptAiProductImprovement(id, proposalId, revision) {
  const response = await axios.post(
    `${endpoint}/ai/challenges/${id}/improvements/${proposalId}/accept`,
    { revision },
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function createProductSubmission(challengeId, submission) {
  const response = await axios.post(
    `${endpoint}/challenges/${challengeId}/submissions`,
    submission,
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function getMyProductSubmission(challengeId) {
  const response = await axios.get(
    `${endpoint}/challenges/${challengeId}/submissions/mine`,
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function updateMyProductSubmission(challengeId, submission, revision) {
  const response = await axios.put(
    `${endpoint}/challenges/${challengeId}/submissions/mine`,
    { ...submission, revision },
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function getChallengeSubmissions(challengeId, page, limit, options = {}) {
  const response = await axios.get(
    `${endpoint}/challenges/${challengeId}/submissions`,
    { ...authenticatedConfig(options), params: { page, limit } },
  );
  return response.data;
}

export async function getChallengeEvaluations(challengeId, options = {}) {
  const response = await axios.get(
    `${endpoint}/challenges/${challengeId}/evaluations`,
    authenticatedConfig(options),
  );
  return response.data.data;
}

export async function requestProductEvaluation(challengeId, submissionId, options = {}) {
  const response = await axios.post(
    `${endpoint}/challenges/${challengeId}/submissions/${submissionId}/evaluations`,
    {},
    authenticatedConfig(options),
  );
  return response.data.data;
}

export async function getProductEvaluation(evaluationId) {
  const response = await axios.get(`${endpoint}/evaluations/${evaluationId}`, authenticatedConfig());
  return response.data.data;
}

export async function getRepositoryInspection(evaluationId) {
  const response = await axios.get(`${endpoint}/evaluations/${evaluationId}/repository-evidence`, authenticatedConfig());
  return response.data.data;
}

export async function startRepositoryInspection(evaluationId) {
  const response = await axios.post(
    `${endpoint}/evaluations/${evaluationId}/repository-inspection`,
    {},
    authenticatedConfig(),
  );
  return response.data;
}

export async function requestAiProductEvaluation(evaluationId) {
  const response = await axios.post(`${endpoint}/evaluations/${evaluationId}/ai-assessment`, {}, authenticatedConfig());
  return response.data.data;
}

export async function getAiProductEvaluation(evaluationId, options = {}) {
  const response = await axios.get(`${endpoint}/evaluations/${evaluationId}/assessment`, authenticatedConfig(options));
  return response.data.data;
}

export async function submitProductEvaluationReview(evaluationId, criterionScores, feedback) {
  const response = await axios.put(
    `${endpoint}/evaluations/${evaluationId}/review`,
    { criterionScores, feedback },
    authenticatedConfig(),
  );
  return response.data.data;
}

export async function finalizeProductEvaluation(evaluationId, criterionScores, feedback) {
  const response = await axios.post(
    `${endpoint}/evaluations/${evaluationId}/finalize`,
    { criterionScores, feedback, confirmation: true },
    authenticatedConfig(),
  );
  return response.data.data;
}

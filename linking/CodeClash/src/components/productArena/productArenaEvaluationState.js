
export function mapEvaluationLifecycle(lifecycle) {
  if (lifecycle === "host_finalized") return "finalized";
  if (lifecycle === "awaiting_host_review") return "awaiting_review";
  if (lifecycle === "processing") return "processing";
  if (lifecycle === "failed") return "failed";
  return "queued";
}

export function isActiveEvaluationStatus(status) {
  return ["queued", "inspecting", "processing"].includes(status);
}

function evaluationSubmissionId(evaluation) {
  const submission = evaluation.submission;
  return String(submission && typeof submission === "object" ? submission._id : submission);
}

function revisionOf(evaluation) {
  const revision = Number(evaluation.submissionRevision);
  return Number.isFinite(revision) ? revision : -1;
}

function createdAtOf(evaluation) {
  const timestamp = new Date(evaluation.createdAt || 0).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function compareEvaluations(left, right) {
  const revisionDifference = revisionOf(left) - revisionOf(right);
  if (revisionDifference !== 0) return revisionDifference;

  const createdAtDifference = createdAtOf(left) - createdAtOf(right);
  if (createdAtDifference !== 0) return createdAtDifference;

  return String(left._id || "").localeCompare(String(right._id || ""));
}

export function latestEvaluationsBySubmission(evaluations) {
  const latest = {};
  for (const evaluation of evaluations || []) {
    const submissionId = evaluationSubmissionId(evaluation);
    const current = latest[submissionId];
    if (!current || compareEvaluations(evaluation, current) > 0) {
      latest[submissionId] = evaluation;
    }
  }
  return latest;
}

export function mergeLatestEvaluations(currentEvaluations, incomingEvaluations) {
  const merged = { ...(currentEvaluations || {}) };
  for (const [submissionId, evaluation] of Object.entries(latestEvaluationsBySubmission(incomingEvaluations))) {
    const current = merged[submissionId];
    if (!current || compareEvaluations(evaluation, current) >= 0) {
      merged[submissionId] = evaluation;
    }
  }
  return merged;
}

export function evaluationStatusBySubmission(evaluations) {
  const latest = latestEvaluationsBySubmission(evaluations);
  return Object.fromEntries(
    Object.entries(latest).map(([submissionId, evaluation]) => [
      submissionId,
      mapEvaluationLifecycle(evaluation.lifecycleStage),
    ]),
  );
}

export function mergeEvaluationStatuses(currentStatuses, currentEvaluations, nextEvaluations) {
  const statuses = evaluationStatusBySubmission(Object.values(nextEvaluations || {}));
  const merged = { ...(currentStatuses || {}) };
  for (const [submissionId, nextEvaluation] of Object.entries(nextEvaluations || {})) {
    const currentEvaluation = currentEvaluations?.[submissionId];
    const currentStatus = merged[submissionId];
    const nextStatus = statuses[submissionId];
    if (
      currentEvaluation &&
      String(currentEvaluation._id) === String(nextEvaluation._id) &&
      currentStatus &&
      (["failed", "finalized"].includes(currentStatus) ||
        statusProgress(currentStatus) > statusProgress(nextStatus))
    ) {
      continue;
    }
    merged[submissionId] = nextStatus;
  }
  return merged;
}

function statusProgress(status) {
  return {
    queued: 0,
    inspecting: 1,
    processing: 2,
    awaiting_review: 3,
    finalized: 4,
    failed: 4,
  }[status] ?? -1;
}

export function restoreEvaluationDrafts(draftScores, feedbackByEvaluation, evaluationId, assessment) {
  const id = String(evaluationId);
  const hasSavedScores = Object.prototype.hasOwnProperty.call(assessment, "hostAdjustedScores");
  const scores = hasSavedScores
    ? assessment.hostAdjustedScores
    : Object.fromEntries(
      (assessment.aiAssessment?.criteria || []).map((criterion) => [
        criterion.criterionId,
        criterion.score,
      ]),
    );

  return {
    draftScores: Object.prototype.hasOwnProperty.call(draftScores || {}, id)
      ? draftScores
      : { ...(draftScores || {}), [id]: scores || {} },
    feedbackByEvaluation: Object.prototype.hasOwnProperty.call(feedbackByEvaluation || {}, id)
      ? feedbackByEvaluation
      : { ...(feedbackByEvaluation || {}), [id]: assessment.hostFeedback || "" },
  };
}

export function isCurrentEvaluationRequest(isMounted, requestId, latestRequestId) {
  return isMounted && requestId === latestRequestId;
}

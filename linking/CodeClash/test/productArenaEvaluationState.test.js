import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluationStatusBySubmission,
  isCurrentEvaluationRequest,
  isActiveEvaluationStatus,
  latestEvaluationsBySubmission,
  mapEvaluationLifecycle,
  mergeEvaluationStatuses,
  mergeLatestEvaluations,
  restoreEvaluationDrafts,
} from "../src/components/productArena/productArenaEvaluationState.js";

test("existing evaluation state restores after reload", () => {
  const statuses = evaluationStatusBySubmission([
    { submission: "submission-1", lifecycleStage: "queued" },
    { submission: "submission-2", lifecycleStage: "processing" },
    { submission: "submission-3", lifecycleStage: "awaiting_host_review" },
    { submission: "submission-4", lifecycleStage: "host_finalized" },
    { submission: "submission-5", lifecycleStage: "failed" },
  ]);
  assert.deepEqual(statuses, {
    "submission-1": "queued",
    "submission-2": "processing",
    "submission-3": "awaiting_review",
    "submission-4": "finalized",
    "submission-5": "failed",
  });
});

test("only active states poll and terminal states stop polling", () => {
  assert.equal(isActiveEvaluationStatus("queued"), true);
  assert.equal(isActiveEvaluationStatus("inspecting"), true);
  assert.equal(isActiveEvaluationStatus("processing"), true);
  assert.equal(isActiveEvaluationStatus("awaiting_review"), false);
  assert.equal(isActiveEvaluationStatus("failed"), false);
  assert.equal(isActiveEvaluationStatus("finalized"), false);
});

test("unknown lifecycle values do not claim terminal success", () => {
  assert.equal(mapEvaluationLifecycle("repository_evidence_pending"), "queued");
  assert.equal(mapEvaluationLifecycle("unexpected"), "queued");
});

test("latest evaluation is selected by revision, creation time, then stable id", () => {
  const evaluations = [
    { _id: "eval-z", submission: "submission-1", submissionRevision: 3, createdAt: "2026-01-02", lifecycleStage: "processing" },
    { _id: "eval-b", submission: "submission-1", submissionRevision: 3, createdAt: "2026-01-03", lifecycleStage: "awaiting_host_review" },
    { _id: "eval-a", submission: "submission-1", submissionRevision: 3, createdAt: "2026-01-03", lifecycleStage: "processing" },
    { _id: "eval-new-revision", submission: "submission-1", submissionRevision: 4, createdAt: "2025-01-01", lifecycleStage: "queued" },
  ];

  assert.equal(latestEvaluationsBySubmission(evaluations)["submission-1"]._id, "eval-new-revision");
  assert.equal(
    evaluationStatusBySubmission(evaluations)["submission-1"],
    "queued",
  );
  assert.equal(
    latestEvaluationsBySubmission(evaluations.slice(0, 3))["submission-1"]._id,
    "eval-b",
  );
});

test("older evaluation responses cannot replace a newer revision", () => {
  const current = {
    "submission-1": {
      _id: "new",
      submission: "submission-1",
      submissionRevision: 5,
      createdAt: "2026-02-01",
      lifecycleStage: "processing",
    },
  };
  const merged = mergeLatestEvaluations(current, [{
    _id: "old",
    submission: "submission-1",
    submissionRevision: 4,
    createdAt: "2026-02-02",
    lifecycleStage: "queued",
  }]);

  assert.equal(merged["submission-1"]._id, "new");
});

test("stale status refresh cannot regress the selected evaluation", () => {
  const evaluation = {
    _id: "eval-1",
    submission: "submission-1",
    submissionRevision: 2,
    createdAt: "2026-01-01",
    lifecycleStage: "queued",
  };
  const statuses = mergeEvaluationStatuses(
    { "submission-1": "processing" },
    { "submission-1": evaluation },
    { "submission-1": evaluation },
  );

  assert.equal(statuses["submission-1"], "processing");
});

test("stale and unmounted evaluation requests are rejected", () => {
  assert.equal(isCurrentEvaluationRequest(true, 3, 3), true);
  assert.equal(isCurrentEvaluationRequest(true, 2, 3), false);
  assert.equal(isCurrentEvaluationRequest(false, 3, 3), false);
});

test("saved host review is restored separately from AI assessment", () => {
  const assessment = {
    hostAdjustedScores: { correctness: 87 },
    hostFeedback: "Strong work",
    aiAssessment: {
      criteria: [{ criterionId: "correctness", score: 72 }],
    },
  };
  const restored = restoreEvaluationDrafts({}, {}, "evaluation-1", assessment);

  assert.deepEqual(restored.draftScores["evaluation-1"], { correctness: 87 });
  assert.equal(restored.feedbackByEvaluation["evaluation-1"], "Strong work");
  assert.equal(assessment.aiAssessment.criteria[0].score, 72);
});

test("local host draft survives a status refresh", () => {
  const localScores = { "evaluation-1": { correctness: 91 } };
  const localFeedback = { "evaluation-1": "Unsaved edits" };
  const refreshed = restoreEvaluationDrafts(localScores, localFeedback, "evaluation-1", {
    hostAdjustedScores: { correctness: 80 },
    hostFeedback: "Previously saved",
    aiAssessment: { criteria: [{ criterionId: "correctness", score: 70 }] },
  });

  assert.equal(refreshed.draftScores, localScores);
  assert.equal(refreshed.feedbackByEvaluation, localFeedback);
  assert.deepEqual(refreshed.draftScores["evaluation-1"], { correctness: 91 });
  assert.equal(refreshed.feedbackByEvaluation["evaluation-1"], "Unsaved edits");
});

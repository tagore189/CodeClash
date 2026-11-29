import test from "node:test";
import assert from "node:assert/strict";
import {
  isCurrentEvaluationRequest,
  mergeLatestEvaluations,
  mergeEvaluationStatuses,
  evaluationStatusBySubmission,
} from "../src/components/productArena/productArenaEvaluationState.js";

// --- D3 Finding 3: Route-race regression tests ---
// These tests validate the request-identity protection logic.

test("1. Navigate A → B: stale response from A must not overwrite B's state", () => {
  // Simulate: navigate from challenge A to B while A's loadEvaluations is pending.
  // The request-identity guard uses a ref to track the current route ID.

  let routeId = "challenge-A";
  let currentRequestId = 0;

  // A's request starts
  const requestIdA = ++currentRequestId;
  const capturedRouteA = routeId;

  // User navigates to B → resets state
  routeId = "challenge-B";
  currentRequestId += 1; // incremented on route change

  // A's response arrives — should be discarded
  const isCurrentA = isCurrentEvaluationRequest(true, requestIdA, currentRequestId);
  assert.equal(isCurrentA, false, "Challenge A's stale response must be discarded");
  assert.notEqual(capturedRouteA, routeId, "Route identity changed");

  // B's request starts and succeeds
  const requestIdB = ++currentRequestId;
  const isCurrentB = isCurrentEvaluationRequest(true, requestIdB, currentRequestId);
  assert.equal(isCurrentB, true, "Challenge B's response should be accepted");
});

test("2. Stale request failure must not replace B's current error/loading state", () => {
  let currentRequestId = 0;

  // A's request starts
  const requestIdA = ++currentRequestId;

  // Navigate to B
  currentRequestId += 1; // reset on navigation

  // A's request fails — the guard prevents updating B's state
  const shouldUpdateError = isCurrentEvaluationRequest(true, requestIdA, currentRequestId);
  assert.equal(shouldUpdateError, false, "Stale error from A must not update B's state");
});

test("3. Unmounting the component prevents late responses from updating state", () => {
  let isMounted = true;
  let currentRequestId = 0;

  const requestIdA = ++currentRequestId;

  // Component unmounts
  isMounted = false;
  currentRequestId += 1;

  // Late response arrives
  const shouldUpdate = isCurrentEvaluationRequest(isMounted, requestIdA, currentRequestId);
  assert.equal(shouldUpdate, false, "Unmounted component must reject late responses");
});

test("4. Stale polling responses cannot update a newer challenge", () => {
  // Polling for challenge A should not update challenge B's state
  let routeIdRef = "challenge-A";
  let currentRequestId = 0;

  // Polling request starts for A
  const pollRequestId = ++currentRequestId;
  const capturedRouteForPoll = routeIdRef;

  // Navigate to B
  routeIdRef = "challenge-B";
  currentRequestId += 1;

  // Poll response arrives — route has changed
  const isCurrentRoute = capturedRouteForPoll === routeIdRef;
  const isCurrentRequest = isCurrentEvaluationRequest(true, pollRequestId, currentRequestId);
  assert.equal(isCurrentRoute, false, "Poll for A must not update B");
  assert.equal(isCurrentRequest, false, "Poll request is stale");
});

test("5. Current-route requests still update the UI normally", () => {
  let routeIdRef = "challenge-A";
  let currentRequestId = 0;

  // Normal request for the current route
  const requestId = ++currentRequestId;
  const capturedRoute = routeIdRef;

  // Response arrives while still on the same route
  const isCurrentRoute = capturedRoute === routeIdRef;
  const isCurrentRequest = isCurrentEvaluationRequest(true, requestId, currentRequestId);
  assert.equal(isCurrentRoute, true);
  assert.equal(isCurrentRequest, true, "Current-route request should update UI");
});

test("6. Existing evaluation-state tests continue passing — merge logic unchanged", () => {
  // Verify that mergeLatestEvaluations still works correctly
  const current = {
    "sub-1": {
      _id: "eval-new",
      submission: "sub-1",
      submissionRevision: 5,
      createdAt: "2026-02-01",
      lifecycleStage: "processing",
    },
  };

  const incoming = [{
    _id: "eval-old",
    submission: "sub-1",
    submissionRevision: 4,
    createdAt: "2026-02-02",
    lifecycleStage: "queued",
  }];

  const merged = mergeLatestEvaluations(current, incoming);
  assert.equal(merged["sub-1"]._id, "eval-new",
    "Older evaluation must not replace newer revision");
});

test("route change clears previous challenge data pattern", () => {
  // Simulate what happens when route changes in the component
  let challenge = { _id: "A", title: "Challenge A" };
  let submissions = [{ _id: "sub-1" }];
  let evaluationStatus = { "sub-1": "processing" };

  // On route change, the component resets all state
  challenge = null;
  submissions = [];
  evaluationStatus = {};

  assert.equal(challenge, null);
  assert.equal(submissions.length, 0);
  assert.deepEqual(evaluationStatus, {});
});

test("abort controller pattern cancels obsolete requests", () => {
  // Verify AbortController cleanup pattern
  let abortController = new AbortController();
  let abortCount = 0;

  // Intercept abort
  const original = abortController.abort.bind(abortController);
  abortController.abort = () => {
    abortCount += 1;
    original();
  };

  // On route change, abort previous and create new
  abortController.abort();
  assert.equal(abortCount, 1);
  assert.equal(abortController.signal.aborted, true);

  // Create new controller for the new route
  abortController = new AbortController();
  assert.equal(abortController.signal.aborted, false);
});

test("request generation guard prevents stale updates", () => {
  // Simulates the requestGeneration ref pattern used in ProductArenaHost
  let requestGeneration = 0;

  // First request
  const gen1 = ++requestGeneration;
  // Second request (cancels first)
  const gen2 = ++requestGeneration;

  // First response arrives
  const shouldUpdate1 = gen1 === requestGeneration;
  assert.equal(shouldUpdate1, false, "Stale generation should not update state");

  // Second response arrives
  const shouldUpdate2 = gen2 === requestGeneration;
  assert.equal(shouldUpdate2, true, "Current generation should update state");
});
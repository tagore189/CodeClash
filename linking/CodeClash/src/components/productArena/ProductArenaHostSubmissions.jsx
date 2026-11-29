import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import Header from "../../Shared/Header";
import Footer from "../../Shared/Footer";
import {
  finalizeProductEvaluation,
  getAiProductEvaluation,
  getChallengeSubmissions,
  getChallengeEvaluations,
  getMyProductChallenges,
  requestProductEvaluation,
  submitProductEvaluationReview,
} from "../../api/productArena";
import {
  isCurrentEvaluationRequest,
  isActiveEvaluationStatus,
  mergeEvaluationStatuses,
  mergeLatestEvaluations,
  restoreEvaluationDrafts,
} from "./productArenaEvaluationState";
import "./productArena.css";

function getErrorMessage(error) {
  return error.response?.data?.message || "Unable to load submissions.";
}

export default function ProductArenaHostSubmissions() {
  const { id } = useParams();
  const location = useLocation();
  const [challenge, setChallenge] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message] = useState(location.state?.message || "");
  const [assessmentBySubmission, setAssessmentBySubmission] = useState({});
  const [draftScores, setDraftScores] = useState({});
  const [feedbackByEvaluation, setFeedbackByEvaluation] = useState({});
  const [evaluationStatusBySubmission, setEvaluationStatusBySubmission] = useState({});
  const pollingInFlight = useRef(false);
  const isMounted = useRef(false);
  const evaluationRequestId = useRef(0);
  const submissionRequestId = useRef(0);
  const evaluationActionIds = useRef({});
  const latestEvaluations = useRef({});
  // D3 Finding 3: Track the route identity to prevent stale responses
  const routeIdRef = useRef(id);
  const abortControllerRef = useRef(null);
  const isHost = localStorage.getItem("loggedIn") === "true" &&
    localStorage.getItem("userType") === "host";

  // D3 Finding 3: When route changes, abort pending requests and clear stale state
  useEffect(() => {
    routeIdRef.current = id;
    // Clear previous challenge state when navigating to a different route
    setChallenge(null);
    setSubmissions([]);
    setPagination(null);
    setAssessmentBySubmission({});
    setDraftScores({});
    setFeedbackByEvaluation({});
    setEvaluationStatusBySubmission({});
    setLoading(true);
    setError("");
    evaluationRequestId.current += 1;
    submissionRequestId.current += 1;
    evaluationActionIds.current = {};
    latestEvaluations.current = {};
    pollingInFlight.current = false;
    // Abort any in-flight requests
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();
  }, [id]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      evaluationRequestId.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // D3 Finding 3: Helper to check if we're still on the same route
  const isCurrentRoute = useCallback((capturedId) => {
    return isMounted.current && routeIdRef.current === capturedId;
  }, []);

  const loadChallenge = useCallback(async () => {
    const capturedId = id;
    const signal = abortControllerRef.current?.signal;
    try {
      setError("");
      const challenges = await getMyProductChallenges({ signal });
      if (!isCurrentRoute(capturedId)) return;
      const found = challenges.find((item) => String(item._id) === String(capturedId));
      if (found) setChallenge(found);
    } catch (loadError) {
      if (loadError?.code === "ERR_CANCELED" || loadError?.name === "AbortError") return;
      if (isCurrentRoute(capturedId)) setError(getErrorMessage(loadError));
    } finally {
      if (isCurrentRoute(capturedId)) setLoading(false);
    }
  }, [id, isCurrentRoute]);

  useEffect(() => {
    if (isHost) loadChallenge();
  }, [isHost, loadChallenge]);

  const loadSubmissions = useCallback(async (page = 1, limit = 20) => {
    const capturedId = id;
    const reqId = ++submissionRequestId.current;
    const signal = abortControllerRef.current?.signal;
    try {
      setError("");
      const data = await getChallengeSubmissions(capturedId, page, limit, { signal });
      if (!isCurrentRoute(capturedId) || reqId !== submissionRequestId.current) return;
      setSubmissions(data.data || []);
      setPagination(data.pagination || null);
    } catch (loadError) {
      if (loadError?.code === "ERR_CANCELED" || loadError?.name === "AbortError") return;
      if (isCurrentRoute(capturedId) && reqId === submissionRequestId.current) {
        setError(getErrorMessage(loadError));
      }
    }
  }, [id, isCurrentRoute]);

  const loadEvaluations = useCallback(async () => {
    const capturedId = id;
    const signal = abortControllerRef.current?.signal;
    const requestId = ++evaluationRequestId.current;
    try {
      const evaluations = await getChallengeEvaluations(capturedId, { signal });
      if (!isCurrentEvaluationRequest(isMounted.current, requestId, evaluationRequestId.current)) return;
      if (!isCurrentRoute(capturedId)) return;

      const previousEvaluations = latestEvaluations.current;
      const nextEvaluations = mergeLatestEvaluations(previousEvaluations, evaluations);
      latestEvaluations.current = nextEvaluations;
      setEvaluationStatusBySubmission((current) =>
        mergeEvaluationStatuses(current, previousEvaluations, nextEvaluations));

      const evaluationsWithAssessments = Object.values(nextEvaluations).filter(
        (evaluation) =>
          evaluation.lifecycleStage === "awaiting_host_review" ||
          evaluation.lifecycleStage === "host_finalized",
      );
      const assessmentResults = await Promise.all(evaluationsWithAssessments.map(async (evaluation) => {
        try {
          return [evaluation, await getAiProductEvaluation(evaluation._id, { signal }), null];
        } catch (assessmentError) {
          return [evaluation, null, assessmentError];
        }
      }));
      if (!isCurrentEvaluationRequest(isMounted.current, requestId, evaluationRequestId.current)) return;
      if (!isCurrentRoute(capturedId)) return;

      const assessmentErrors = assessmentResults
        .map(([, , assessmentError]) => assessmentError)
        .filter((err) => err && err.code !== "ERR_CANCELED" && err.name !== "AbortError");
      if (assessmentErrors.some((assessmentError) => assessmentError.response?.status === 401)) {
        setError("Your session expired. Sign in again.");
      } else if (assessmentErrors.length > 0) {
        setError("Unable to load saved evaluation results. Refresh to retry.");
      }

      setAssessmentBySubmission((current) => Object.fromEntries(
        Object.entries(current).filter(([submissionId, assessment]) =>
          String(nextEvaluations[submissionId]?._id) === String(assessment.evaluation)),
      ));

      for (const [evaluation, assessment] of assessmentResults) {
        const submissionId = String(evaluation.submission?._id ?? evaluation.submission);
        if (
          !assessment ||
          String(latestEvaluations.current[submissionId]?._id) !== String(evaluation._id)
        ) continue;

        setAssessmentBySubmission((current) => ({ ...current, [submissionId]: assessment }));
        setDraftScores((current) =>
          restoreEvaluationDrafts(current, {}, evaluation._id, assessment).draftScores);
        setFeedbackByEvaluation((current) =>
          restoreEvaluationDrafts({}, current, evaluation._id, assessment).feedbackByEvaluation);
      }
    } catch (loadError) {
      if (loadError?.code === "ERR_CANCELED" || loadError?.name === "AbortError") return;
      if (!isCurrentEvaluationRequest(isMounted.current, requestId, evaluationRequestId.current)) return;
      if (!isCurrentRoute(capturedId)) return;
      if (loadError.response?.status === 401) {
        setError("Your session expired. Sign in again.");
      } else {
        setError(getErrorMessage(loadError));
      }
    }
  }, [id, isCurrentRoute]);

  useEffect(() => {
    if (challenge) {
      loadSubmissions();
      loadEvaluations();
    }
  }, [challenge, loadSubmissions, loadEvaluations]);

  useEffect(() => {
    if (!challenge) return undefined;
    // D3 Finding 3: Scope polling to the currently active challenge
    const capturedId = id;
    const timer = window.setInterval(async () => {
      if (pollingInFlight.current) return;
      if (!isCurrentRoute(capturedId)) return;
      const active = Object.values(evaluationStatusBySubmission).some(isActiveEvaluationStatus);
      if (!active) return;
      pollingInFlight.current = true;
      try {
        await loadEvaluations();
      } finally {
        pollingInFlight.current = false;
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [challenge, evaluationStatusBySubmission, loadEvaluations, id, isCurrentRoute]);

  async function changePage(page) {
    await loadSubmissions(page, pagination ? pagination.limit : 20);
  }

  async function evaluateSubmission(submission) {
    const capturedId = id;
    const signal = abortControllerRef.current?.signal;
    const submissionId = String(submission._id);
    const actionId = (evaluationActionIds.current[submissionId] || 0) + 1;
    evaluationActionIds.current[submissionId] = actionId;
    const actionIsCurrent = () =>
      isCurrentRoute(capturedId) &&
      isCurrentEvaluationRequest(
        isMounted.current,
        actionId,
        evaluationActionIds.current[submissionId],
      );
    const updateActionStatus = (status, evaluationId) => {
      const current = latestEvaluations.current[submissionId];
      if (
        actionIsCurrent() &&
        (!evaluationId || String(current?._id) === String(evaluationId))
      ) {
        setEvaluationStatusBySubmission((currentStatuses) => ({
          ...currentStatuses,
          [submissionId]: status,
        }));
      }
    };
    try {
      setError("");
      updateActionStatus("queued");
      const evaluation = await requestProductEvaluation(capturedId, submission._id, { signal });
      if (!actionIsCurrent()) return;
      latestEvaluations.current = mergeLatestEvaluations(latestEvaluations.current, [evaluation]);
      await loadEvaluations();
    } catch (loadError) {
      if (loadError?.code === "ERR_CANCELED" || loadError?.name === "AbortError") return;
      if (actionIsCurrent()) {
        setError(loadError.response?.status === 401
          ? "Your session expired. Sign in again."
          : getErrorMessage(loadError));
        await loadEvaluations();
      }
    }
  }

  function updateDraftScore(evaluationId, criterionId, value) {
    setDraftScores((current) => ({
      ...current,
      [evaluationId]: { ...(current[evaluationId] || {}), [criterionId]: Number(value) },
    }));
  }

  async function saveReview(submissionId, evaluationId) {
    const capturedId = id;
    const signal = abortControllerRef.current?.signal;
    try {
      await submitProductEvaluationReview(
        evaluationId,
        draftScores[evaluationId] || {},
        feedbackByEvaluation[evaluationId] || "",
      );
      if (!isCurrentRoute(capturedId) || String(latestEvaluations.current[String(submissionId)]?._id) !== String(evaluationId)) return;
      const assessment = await getAiProductEvaluation(evaluationId, { signal });
      if (!isCurrentRoute(capturedId) || String(latestEvaluations.current[String(submissionId)]?._id) !== String(evaluationId)) return;
      setAssessmentBySubmission((current) => ({ ...current, [submissionId]: assessment }));
    } catch (loadError) {
      if (loadError?.code === "ERR_CANCELED" || loadError?.name === "AbortError") return;
      if (isCurrentRoute(capturedId)) setError(getErrorMessage(loadError));
    }
  }

  async function finalizeReview(submissionId, evaluationId) {
    if (!window.confirm("Finalize this evaluation? This result cannot be silently overwritten.")) return;
    const capturedId = id;
    const signal = abortControllerRef.current?.signal;
    try {
      await finalizeProductEvaluation(
        evaluationId,
        draftScores[evaluationId] || {},
        feedbackByEvaluation[evaluationId] || "",
      );
      if (!isCurrentRoute(capturedId) || String(latestEvaluations.current[String(submissionId)]?._id) !== String(evaluationId)) return;
      const assessment = await getAiProductEvaluation(evaluationId, { signal });
      if (!isCurrentRoute(capturedId) || String(latestEvaluations.current[String(submissionId)]?._id) !== String(evaluationId)) return;
      setAssessmentBySubmission((current) => ({ ...current, [submissionId]: assessment }));
    } catch (loadError) {
      if (loadError?.code === "ERR_CANCELED" || loadError?.name === "AbortError") return;
      if (isCurrentRoute(capturedId)) setError(getErrorMessage(loadError));
    }
  }

  return (
    <div className="product-arena-page">
      <Header />
      <main className="product-arena-content product-arena-detail">
        <Link className="product-arena-back" to="/product-arena/host">← Host challenges</Link>
        <h1>Submissions</h1>
        {!isHost ? (
          <p className="product-arena-message error" role="alert">
            Host access is required. Sign in with an authorized host account.
          </p>
        ) : loading ? (
          <p className="product-arena-message" role="status">Loading submissions…</p>
        ) : error && !challenge ? (
          <p className="product-arena-message error" role="alert">{error}</p>
        ) : !challenge ? (
          <p className="product-arena-message error" role="alert">
            Challenge not found or you do not own it.
          </p>
        ) : (
          <>
            <div className="product-arena-card-meta">
              <span>{challenge.category || "Uncategorized"}</span>
              <span>{challenge.status}</span>
            </div>
            <h2>{challenge.title || "Untitled challenge"}</h2>
            <p>{challenge.summary || "No summary."}</p>
            {message && <p className="product-arena-message success" role="status">{message}</p>}
            {error && <p className="product-arena-message error" role="alert">{error}</p>}
            {submissions.length === 0 ? (
              <p className="product-arena-message">No submissions yet for this challenge.</p>
            ) : (
              <>
                <section className="product-arena-grid" aria-label="Submissions">
                  {submissions.map((item) => (
                    <article className="product-arena-card" key={item._id}>
                      <div className="product-arena-card-meta">
                        <span>{item.status}</span>
                        <span>rev {item.revision ?? 0}</span>
                      </div>
                      <h3>{item.participant?.profile?.fullName || item.participant?.username || "Participant"}</h3>
                      <p>
                        <strong>Repository:</strong>{" "}
                        <a href={item.repositoryUrl} target="_blank" rel="noopener noreferrer">
                          {item.repositoryUrl}
                        </a>
                      </p>
                      <p>
                        <strong>Deployed:</strong>{" "}
                        <a href={item.deployedUrl} target="_blank" rel="noopener noreferrer">
                          {item.deployedUrl}
                        </a>
                      </p>
                      <p>
                        <strong>Commit SHA:</strong> {item.commitSha}
                      </p>
                      {item.description && (
                        <p>
                          <strong>Description:</strong> {item.description}
                        </p>
                      )}
                      {assessmentBySubmission[item._id]?.aiAssessment ? (
                        (() => {
                          const assessment = assessmentBySubmission[item._id];
                          const evaluationId = assessment.evaluation;
                          const ai = assessment.aiAssessment;
                          return (
                            <section className="product-arena-card" aria-label="AI evaluation review">
                              <h3>AI-proposed evaluation (provisional)</h3>
                              <p><strong>Proposed overall score:</strong> {ai.proposedOverallScore}</p>
                              <p><strong>Status:</strong> {assessment.status}</p>
                              {ai.criteria.map((criterion) => (
                                <div key={criterion.criterionId}>
                                  <strong>{criterion.label || criterion.criterionId}</strong>
                                  <span> (weight {criterion.weight})</span>
                                  <p>{criterion.explanation}</p>
                                  <p>Evidence: {(criterion.evidenceRefs || []).join(", ") || "None"}</p>
                                  <p>Missing: {(criterion.missingEvidence || []).join(", ") || "None"}</p>
                                  <p>Confidence: {criterion.confidence}</p>
                                  <label>
                                    Host-adjusted score
                                    <input
                                      type="number"
                                      min="0"
                                      max="100"
                                      value={(draftScores[evaluationId] || {})[criterion.criterionId] ?? criterion.score}
                                      onChange={(event) => updateDraftScore(evaluationId, criterion.criterionId, event.target.value)}
                                    />
                                  </label>
                                </div>
                              ))}
                              <p><strong>Strengths:</strong> {(ai.strengths || []).join("; ") || "None"}</p>
                              <p><strong>Weaknesses:</strong> {(ai.weaknesses || []).join("; ") || "None"}</p>
                              <p><strong>Security observations:</strong> {(ai.securityObservations || []).join("; ") || "None"}</p>
                              <p><strong>Limitations:</strong> {(ai.limitations || []).join("; ") || "None"}</p>
                              <label>
                                Host feedback
                                <textarea
                                  maxLength="5000"
                                  value={feedbackByEvaluation[evaluationId] || ""}
                                  onChange={(event) => setFeedbackByEvaluation((current) => ({
                                    ...current,
                                    [evaluationId]: event.target.value,
                                  }))}
                                />
                              </label>
                              <div className="product-arena-form-actions">
                                <button
                                  type="button"
                                  className="product-arena-secondary-button"
                                  onClick={() => saveReview(item._id, evaluationId)}
                                >
                                  Save host review
                                </button>
                                <button
                                  type="button"
                                  className="product-arena-primary-button"
                                  onClick={() => finalizeReview(item._id, evaluationId)}
                                >
                                  Finalize evaluation
                                </button>
                              </div>
                              {assessment.result?.status === "finalized" && (
                                <p><strong>Host-finalized score:</strong> {assessment.result.finalScore}</p>
                              )}
                            </section>
                          );
                        })()
                      ) : (
                        <>
                          {evaluationStatusBySubmission[item._id] && (
                            <p className="product-arena-message" role="status">
                              Evaluation status: {evaluationStatusBySubmission[item._id].replaceAll("_", " ")}
                            </p>
                          )}
                          <button
                            type="button"
                            className="product-arena-secondary-button"
                            onClick={() => evaluateSubmission(item)}
                            disabled={["queued", "inspecting", "processing"].includes(evaluationStatusBySubmission[item._id])}
                          >
                            Request AI evaluation
                          </button>
                        </>
                      )}
                      <p className="product-arena-duration">
                        Submitted: {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </article>
                  ))}
                </section>
                {pagination && (
                  <div className="product-arena-form-actions">
                    {pagination.page > 1 && (
                      <button
                        className="product-arena-secondary-button"
                        onClick={() => changePage(pagination.page - 1)}
                        disabled={pagination.page <= 1}
                      >
                        Previous
                      </button>
                    )}
                    <span className="product-arena-message">
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    {pagination.page < pagination.totalPages && (
                      <button
                        className="product-arena-secondary-button"
                        onClick={() => changePage(pagination.page + 1)}
                        disabled={pagination.page >= pagination.totalPages}
                      >
                        Next
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

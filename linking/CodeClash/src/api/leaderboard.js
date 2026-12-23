import API_BASES from "./apiConfig.js";
import { legacyAuthHeaders } from "./apiConfig.js";
import { csrfHeaders } from "./csrf.js";

// Fetch leaderboard (if needed elsewhere)
export async function getLeaderboard() {
  const res = await fetch(`${API_BASES.leader}/leaderboard`, {
    credentials: "include",
    headers: legacyAuthHeaders(),
  });
  if (!res.ok) {
    const error = new Error(`Failed to fetch leaderboard: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const data = await res.json();
  const arr = data?.data ?? data;
  // Normalize entries so UI can render consistently
  return (Array.isArray(arr) ? arr : []).map((e) => ({
    _id: e._id || e.id,
    username: e.username || e.user?.username || e.user || e.user?.name || "Unknown",
    score: e.score ?? 0,
    submittedAt: e.submittedAt || e.createdAt || null,
    status: e.status || (typeof e.score === "number" ? "graded" : "submitted"),
    challengeId: e.contest?._id || e.contestId || e.challengeId || null,
    contestId: e.contest?._id || e.contestId || e.challengeId || null,
    challengeTitle: e.contest?.title || e.contestTitle || e.challengeTitle || "Untitled",
  }));
}

// Fetch submissions
export async function getSubmissions() {
  const res = await fetch(`${API_BASES.leader}/submissions`, {
    credentials: "include",
    headers: legacyAuthHeaders(),
  });
  
  if (!res.ok) {
    const error = new Error(`Failed to fetch submissions: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  
  const data = await res.json();
  
  // Handle different response formats
  let arr = data;
  if (data.data) arr = data.data;
  if (data.submissions) arr = data.submissions;
  
  if (!Array.isArray(arr)) {
    throw new Error("Invalid submissions response");
  }
  
  return arr.map((e) => {
    return {
      _id: e._id || e.id,
      userId: e.user?._id || (typeof e.user === "string" ? e.user : null),
      username: e.user?.username || e.username || "Unknown",
      level: e.contest?.level || e.level || "Beginner",
      score: e.score ?? null,
      submittedAt: e.submittedAt || e.createdAt || null,
      // A score alone cannot establish that a legacy record was finalized.
      status: e.status === "Submitted" || e.status === "Draft" ? e.status : "Unknown",
      challengeId: e.contest?._id || e.contestId || null,
      challengeTitle: e.contest?.title || e.challengeTitle || "Untitled",
      hiddenCount: e.hiddenCount,
      sourceNames: e.status === "Submitted" ? e.sourceFiles?.map(file => file.filename) : undefined,
      // Keep original code fields - these should match your MongoDB fields exactly
      htmlCode: e.htmlCode || "",
      cssCode: e.cssCode || "",
      jsCode: e.jsCode || "",
      code: [e.htmlCode, e.cssCode, e.jsCode].filter(Boolean).join("\n\n"),
      files: [
        e.htmlCode ? { filename: "index.html", content: e.htmlCode } : null,
        e.cssCode ? { filename: "styles.css", content: e.cssCode } : null,
        e.jsCode ? { filename: "script.js", content: e.jsCode } : null,
      ].filter(Boolean),
    };
  });
}

export async function getSubmissionFiles(id, signal) {
  const res = await fetch(`${API_BASES.leader}/submissions/${encodeURIComponent(id)}/files`, {
    credentials: "include", headers: legacyAuthHeaders(), signal,
  });
  if (!res.ok) throw new Error("Unable to load submission files");
  const { data } = await res.json();
  if (!Array.isArray(data) || !data.length || data.some(file =>
    typeof file?.filename !== "string" || typeof file.content !== "string")) {
    throw new Error("Incomplete submission files");
  }
  return data;
}

// Grade a submission
export async function gradeSubmission(submissionId, score) {
  const res = await fetch(`${API_BASES.leader}/submissions/${submissionId}/grade`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await csrfHeaders()),
      ...legacyAuthHeaders(),
    },
    credentials: "include",
    body: JSON.stringify({ score }),
  });
  if (!res.ok) {
    const error = new Error(`Failed to grade submission: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  const data = await res.json();
  return data?.data ?? data;
}

import API_BASES from "./apiConfig";

// Fetch leaderboard (if needed elsewhere)
export async function getLeaderboard() {
  const res = await fetch(`${API_BASES.leader}/leaderboard`);
  return res.json();
}

// Fetch submissions
export async function getSubmissions() {
  const res = await fetch(`${API_BASES.leader}/submissions`);
  return res.json();
}

// Grade a submission
export async function gradeSubmission(submissionId, score) {
  const res = await fetch(`${API_BASES.leader}/submissions/${submissionId}/grade`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ score }),
  });
  return res.json();
}

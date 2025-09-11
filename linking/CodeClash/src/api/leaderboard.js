import API_BASES from "./apiConfig";

// Fetch leaderboard (if needed elsewhere)
export async function getLeaderboard() {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_BASES.leader}/leaderboard`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const data = await res.json();
  return data?.data ?? data;
}

// Fetch submissions
export async function getSubmissions() {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_BASES.leader}/submissions`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const data = await res.json();
  return data?.data ?? data;
}

// Grade a submission
export async function gradeSubmission(submissionId, score) {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_BASES.leader}/submissions/${submissionId}/grade`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ score }),
  });
  const data = await res.json();
  return data?.data ?? data;
}

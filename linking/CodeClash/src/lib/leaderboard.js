// Pure ranking helpers for the participant leaderboard.
// Preserves server-provided ordering, score calculation and tie behavior.
export function rankEntries(entries, selectedContest) {
  let graded = entries.filter((entry) => entry.status === "graded");
  if (selectedContest) {
    graded = graded.filter((entry) =>
      String(entry.challengeId || entry.contestId) === String(selectedContest)
    );
  }
  return graded.slice().sort((a, b) =>
    b.score === a.score
      ? new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0)
      : b.score - a.score
  );
}

export function formatSubmittedAt(value) {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value);
  }
}

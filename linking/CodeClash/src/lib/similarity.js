// Bounded, on-demand comparison of primary files. Shared starter code counts too.
function phrases(code) {
  const words = (code || "").slice(0, 24000).match(/[a-zA-Z0-9_$]+/g) || [];
  const result = new Set();
  for (let i = 0; i + 7 <= words.length && i < 2000; i++) result.add(words.slice(i, i + 7).join(" "));
  return result;
}

export function compareEntries(row, rows) {
  const target = phrases(row.code);
  if (target.size < 30) return "Too little distinct code to compare.";
  let best = null;
  let count = 0;
  for (const other of rows) {
    if (other.status !== "Submitted" || !row.challengeId || row.challengeId !== other.challengeId || row._id === other._id) continue;
    const candidate = phrases(other.code);
    if (candidate.size < 30) continue;
    count++;
    let common = 0;
    for (const phrase of candidate) if (target.has(phrase)) common++;
    const score = Math.round(100 * common / (candidate.size + target.size - common));
    if (!best || best.score < score) best = { score, name: other.username };
  }
  return best ? `Closest of ${count} comparable entries: ${best.name} · ${best.score}% phrase overlap.` : "No comparable entries loaded for this contest.";
}

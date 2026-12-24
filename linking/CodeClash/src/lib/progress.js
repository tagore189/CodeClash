import { difficultyLabel } from "./difficulty.js";
export function summarize(rows) {
  const finals = rows.filter((r) => r.status === "Submitted");
  const graded = finals.filter((r) => r.evaluated && Number.isFinite(r.score));
  const scores = graded.map((r) => r.score);
  const days = new Map();
  for (const row of finals) {
    if (!row.submittedAt) continue;
    const d = Math.floor(Date.parse(row.submittedAt) / 86400000);
    days.set(d, (days.get(d) || 0) + 1);
  }
  let last,
    run = 0,
    bestRun = 0;
  for (const d of [...days.keys()].sort((a, b) => a - b)) {
    run = last === d - 1 ? run + 1 : 1;
    bestRun = Math.max(run, bestRun);
    last = d;
  }
  const badges = [
    ["First step", finals.length >= 1, "Submit a challenge"],
    ["Perfect score", scores.includes(100), "Score 100"],
    ["Consistent coder", bestRun >= 7, "Submit on 7 consecutive UTC days"],
    ["Champion", graded.some((r) => r.rank === 1), "Rank first on current grades"],
    ["Rising star", finals.length >= 10, "Submit 10 challenges"],
    [
      "Elite developer",
      finals.filter((r) => difficultyLabel(r.contest?.difficulty) === "Advanced").length >= 5,
      "Submit 5 advanced challenges",
    ],
  ];
  return {
    finals,
    graded,
    days,
    badges,
    average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : "—",
    best: scores.length ? Math.max(...scores) : "—",
  };
}

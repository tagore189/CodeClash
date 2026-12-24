import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../src/lib/progress.js";
test("grade and activity summaries distinguish drafts, pending work, zero grades and streaks", () => {
  const entries = Array.from({ length: 7 }, (_, i) => ({
    status: "Submitted",
    contest: { difficulty: "Hard" },
    submittedAt: new Date(2026, 1, 1 + i, 12).toISOString(),
    evaluated: i < 2,
    score: i === 0 ? 100 : 0,
  }));
  const result = summarize([...entries, { status: "Draft", evaluated: true, score: 92 }]);
  assert.equal(result.average, 50);
  assert.equal(result.best, 100);
  assert.equal(result.days.size, 7);
  assert.deepEqual(
    result.badges.map((b) => b[1]),
    [true, true, true, false, false, true],
  );
  assert.equal(summarize([]).average, "—");
});

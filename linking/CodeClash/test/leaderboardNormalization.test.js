import assert from "node:assert/strict";
import test from "node:test";
import { getLeaderboard } from "../src/api/leaderboard.js";

test("getLeaderboard normalizes entries and preserves server data", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      data: [
        {
          _id: "sub-1",
          username: "ada",
          score: 42,
          submittedAt: "2026-01-01T10:00:00Z",
          status: "graded",
          contest: { _id: "challenge-a", title: "Challenge A" },
        },
        { score: 7, user: { username: "bob" }, status: "submitted" },
      ],
    }),
  });
  globalThis.localStorage = { getItem: () => null };
  t.after(() => {
    globalThis.fetch = originalFetch;
    delete globalThis.localStorage;
  });

  const entries = await getLeaderboard();

  assert.equal(entries.length, 2);
  assert.equal(entries[0].username, "ada");
  assert.equal(entries[0].score, 42);
  assert.equal(entries[0].status, "graded");
  assert.equal(entries[0].challengeTitle, "Challenge A");
  assert.equal(entries[1].username, "bob");
  assert.equal(entries[1].score, 7);
  assert.equal(entries[1].status, "submitted");
});

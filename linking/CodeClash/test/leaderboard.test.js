import assert from "node:assert/strict";
import test from "node:test";
import { getSubmissions } from "../src/api/leaderboard.js";

test("getSubmissions preserves participant IDs for protected live updates", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = globalThis.localStorage;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      data: [
        {
          _id: "submission-id",
          user: { _id: "participant-id", username: "participant" },
          contest: { _id: "challenge-id" },
        },
        {
          _id: "submission-id-2",
          user: "participant-id-2",
          contest: { _id: "challenge-id" },
          username: "participant-2",
        },
      ],
    }),
  });
  globalThis.localStorage = { getItem: () => null };
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalLocalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = originalLocalStorage;
    }
  });

  const submissions = await getSubmissions();

  assert.deepEqual(submissions.map((submission) => submission.userId), [
    "participant-id",
    "participant-id-2",
  ]);
});

test("only an explicit Submitted status permits host grading", async (t) => {
  const records = ["Submitted", "Draft", undefined, null, "graded", "submitted"]
    .map(status => ({ status, score: 98, evaluated: true }));
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({ data: records }),
  }));
  const original = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => null };
  t.after(() => {
    if (original === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = original;
  });
  const rows = await getSubmissions();
  assert.deepEqual(rows.map(row => row.status), [
    "Submitted", "Draft", "Unknown", "Unknown", "Unknown", "Unknown",
  ]);
});

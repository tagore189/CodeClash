import assert from "node:assert/strict";
import test from "node:test";
import { rankEntries } from "../src/lib/leaderboard.js";

const base = (overrides = {}) => ({
  _id: "sub-1",
  username: "participant",
  score: 100,
  submittedAt: "2026-01-01T10:00:00Z",
  status: "graded",
  challengeId: "challenge-a",
  contestId: "challenge-a",
  challengeTitle: "Challenge A",
  ...overrides,
});

test("rankEntries keeps only graded entries", () => {
  const entries = [
    base({ score: 50, status: "graded" }),
    base({ _id: "sub-2", username: "b", score: 90, status: "submitted" }),
    base({ _id: "sub-3", username: "c", score: 70, status: "graded" }),
  ];
  const ranked = rankEntries(entries, "");
  assert.deepEqual(ranked.map((e) => e.username), ["c", "participant"]);
});

test("rankEntries orders by score descending, then earliest submission on ties", () => {
  const entries = [
    base({ _id: "sub-1", username: "a", score: 100, submittedAt: "2026-01-01T12:00:00Z" }),
    base({ _id: "sub-2", username: "b", score: 100, submittedAt: "2026-01-01T10:00:00Z" }),
    base({ _id: "sub-3", username: "c", score: 90, submittedAt: "2026-01-01T09:00:00Z" }),
  ];
  const ranked = rankEntries(entries, "");
  assert.deepEqual(ranked.map((e) => e.username), ["b", "a", "c"]);
});

test("rankEntries filters by selected contest", () => {
  const entries = [
    base({ score: 100, challengeId: "challenge-a", contestId: "challenge-a" }),
    base({ _id: "sub-2", username: "b", score: 200, challengeId: "challenge-b", contestId: "challenge-b" }),
  ];
  const ranked = rankEntries(entries, "challenge-b");
  assert.deepEqual(ranked.map((e) => e.username), ["b"]);
});

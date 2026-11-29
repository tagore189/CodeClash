import test from "node:test";
import assert from "node:assert/strict";
import { MockAiProvider } from "../src/modules/productArena/ai/provider.js";
import { parseAiChallengeOutput } from "../src/modules/productArena/ai/output.js";

const valid = {
  title: "Build a habit tracker", summary: "A small product challenge", category: "Web",
  difficulty: "Beginner", expectedDurationHours: 8, problemStatement: "Build a usable habit tracker.",
  objectives: ["Practice product design"], requiredFeatures: ["Create and complete habits"],
  acceptanceCriteria: ["A user can add a habit"], constraints: [], bonusFeatures: [],
  allowedTechnologies: ["JavaScript"], preferredTechnologies: ["React"],
  rubricWeights: { functionality: 60, usability: 40 },
};

test("AI output accepts a complete schema-safe challenge", () => {
  assert.deepEqual(parseAiChallengeOutput(JSON.stringify(valid)), valid);
});

test("AI output rejects lifecycle fields, malformed JSON, and invalid rubric totals", () => {
  assert.throws(() => parseAiChallengeOutput("not json"), /malformed JSON/);
  assert.throws(() => parseAiChallengeOutput(JSON.stringify({ ...valid, status: "published" })), /unsupported field/);
  assert.throws(() => parseAiChallengeOutput(JSON.stringify({ ...valid, rubricWeights: { quality: 99 } })), /incomplete/);
});

test("mock provider can supply deterministic output without provider credentials", async () => {
  const provider = new MockAiProvider(JSON.stringify(valid));
  assert.equal(await provider.generate({ prompt: "ignored" }), JSON.stringify(valid));
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  validateContactBody,
  validateLegacyChallengeBody,
  validateLegacySubmissionBody,
  validateProfileBody,
} from "../src/middleware/inputValidation.js";

test("legacy challenge validation preserves code contents but rejects unknown fields", () => {
  const body = {
    title: "Test challenge",
    difficulty: "Beginner",
    files: JSON.stringify([{
      filename: "script.js",
      content: "const query = '$where'; // source stays unchanged",
    }]),
  };

  assert.equal(validateLegacyChallengeBody(body), null);
  assert.equal(body.files[0].content, "const query = '$where'; // source stays unchanged");
  assert.match(
    validateLegacyChallengeBody({ ...body, createdBy: "64b000000000000000000001" }),
    /unsupported challenge fields/,
  );
});

test("challenge file validation applies a serialized aggregate size bound", () => {
  const files = Array.from({ length: 16 }, (_, index) => ({
    filename: `file-${index}.js`,
    content: "x".repeat(100000),
  }));
  assert.match(
    validateLegacyChallengeBody({ title: "Large challenge", files }),
    /Combined challenge files exceed/,
  );
});

test("submission validation rejects invalid identifiers and oversized source", () => {
  const valid = {
    contestId: "64b000000000000000000001",
    htmlCode: "<script>const operator = '$gt';</script>",
  };
  assert.equal(validateLegacySubmissionBody(valid), null);
  assert.match(
    validateLegacySubmissionBody({ ...valid, contestId: "not-an-id" }),
    /valid identifier/,
  );
  assert.match(
    validateLegacySubmissionBody({ ...valid, jsCode: "x".repeat(100001) }),
    /100000 characters/,
  );
});

test("profile and contact validation enforce field types and lengths", () => {
  assert.equal(validateProfileBody({ username: "participant", privateAccount: false }), null);
  assert.match(
    validateProfileBody({ username: "participant", role: "host" }),
    /unsupported profile fields/,
  );
  assert.equal(validateContactBody({
    name: "Synthetic User",
    email: "user@example.test",
    message: "Hello",
  }), null);
  assert.match(validateContactBody({
    name: "Synthetic User",
    email: "user@example.test",
    message: "x".repeat(5001),
  }), /5000 characters/);
});

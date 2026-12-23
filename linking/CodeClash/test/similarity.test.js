import test from "node:test";
import assert from "node:assert/strict";
import { compareEntries } from "../src/lib/similarity.js";

test("only finalized work in the same challenge is compared", () => {
  const row = { _id: "1", status: "Submitted", challengeId: "a", code: Array.from({length:80}, (_,i) => "token" + i).join(" ") };
  const other = { ...row, _id: "2", username: "Second" };
  assert.match(compareEntries(row, [row, other]), /100%/);
  assert.match(compareEntries(row, [row, { ...other, challengeId: "b" }, { ...other, status: "Draft" }]), /No comparable/);
});

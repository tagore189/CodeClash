import assert from "node:assert/strict";
import test from "node:test";
import {
  formatTimeRemaining,
  isCompetitionEnded,
  computeDraftState,
  getPreferredFile,
  isCoreFile,
  getDefaultContent,
  validateFileName,
  selectCode,
  workspaceSnapshot, recoverWorkspace,
  getSubmissionFiles,
  LEVELS,
} from "../src/lib/compiler.js";

const future = new Date(Date.now() + 3600 * 1000).toISOString();
const past = new Date(Date.now() - 3600 * 1000).toISOString();

test("LEVELS contains the supported levels", () => {
  assert.deepEqual(LEVELS, ["Beginner", "Intermediate", "Advanced"]);
});

test("formatTimeRemaining returns No deadline when no end time", () => {
  assert.equal(formatTimeRemaining(null), "No deadline");
  assert.equal(formatTimeRemaining(undefined), "No deadline");
  assert.equal(formatTimeRemaining(""), "No deadline");
});

test("isCompetitionEnded returns false for a future deadline", () => {
  assert.equal(isCompetitionEnded(future), false);
});

test("isCompetitionEnded returns true for a past deadline", () => {
  assert.equal(isCompetitionEnded(past), true);
});

test("isCompetitionEnded returns false when no end time", () => {
  assert.equal(isCompetitionEnded(null), false);
});

test("computeDraftState reflects submission and edit state", () => {
  assert.equal(computeDraftState({ submitted: true, isConnected: true }), "Submitted");
  assert.equal(computeDraftState({ draftState: "Update sent" }), "Update sent");
  assert.equal(computeDraftState({ submitted: false, isConnected: false }), "No edits");
});

test("getPreferredFile prefers index/main html then css then js", () => {
  assert.equal(getPreferredFile({ "script.js": "", "index.html": "", "styles.css": "" }), "index.html");
  assert.equal(getPreferredFile({ "app.css": "", "main.js": "" }), "main.js");
  assert.equal(getPreferredFile({ "style.css": "" }), "style.css");
  assert.equal(getPreferredFile({}), null);
});

test("isCoreFile protects required files", () => {
  const single = { "index.html": "" };
  assert.equal(isCoreFile("index.html", single), true);
  assert.equal(isCoreFile("styles.css", { "index.html": "", "styles.css": "" }), false);
  assert.equal(isCoreFile("main.js", { "index.html": "", "main.js": "" }), true);
});

test("getDefaultContent returns templates for known types", () => {
  assert.ok(getDefaultContent("html").startsWith("<!DOCTYPE html>\n<html>"));
  assert.ok(getDefaultContent("css").startsWith("/* New CSS file */"));
  assert.ok(getDefaultContent("js").startsWith("// New JavaScript file"));
  assert.equal(getDefaultContent("unknown"), "// New unknown file");
});

test("validateFileName rejects missing extension", () => {
  const r = validateFileName("index");
  assert.equal(r.ok, false);
  assert.equal(r.error, "Include a valid extension like .html or .js");
});

test("validateFileName accepts html/css/js", () => {
  assert.equal(validateFileName("index.html").ok, true);
  assert.equal(validateFileName("styles.css").ok, true);
  assert.equal(validateFileName("script.js").ok, true);
});

test("validateFileName rejects disallowed types and empty base", () => {
  assert.equal(validateFileName("data.txt").ok, false);
  assert.equal(validateFileName(".html").ok, false);
  assert.equal(validateFileName("  .css  ").ok, false);
});

test("draft and submission code use the same primary files including legacy TS", () => {
  assert.deepEqual(selectCode({ "other.html": "a", "index.html": "b", "x.css": "c", "styles.css": "d", "main.ts": "e" }),
    { htmlCode: "b", cssCode: "d", jsCode: "e" });
  assert.deepEqual(selectCode({}), { htmlCode: "", cssCode: "", jsCode: "" });
});

test("clearing a primary source never substitutes an excluded file", () => {
  const files = { "index.html": "", "other.html": "<p>extra</p>", "styles.css": "",
    "extra.css": "body{}", "script.js": "", "extra.js": "alert(1)" };
  assert.deepEqual(selectCode(files), { htmlCode: "", cssCode: "", jsCode: "" });
  assert.deepEqual(getSubmissionFiles(files).excluded, ["other.html", "extra.css", "extra.js"]);
});

test("submission manifest reports all unrepresented files without modifying inputs", () => {
  const files = Object.freeze({ "app.html": "one", "page.html": "two", "main.css": "css",
    "main.ts": "js", "notes.txt": "notes" });
  assert.deepEqual(getSubmissionFiles(files), {
    html: "app.html", css: "main.css", js: "main.ts", excluded: ["page.html", "notes.txt"],
  });
  assert.deepEqual(getSubmissionFiles({}).excluded, []);
});

test("file names cannot contain paths or control characters", () => {
  for (const name of ["../x.js", "dir\\x.css", "bad\nname.html"]) {
    assert.equal(validateFileName(name).ok, false);
  }
});

test("workspace preview preserves inline code, extra files and literal replacement patterns", async () => {
  const { buildWorkspacePreview } = await import("../src/lib/workspacePreview.js");
  const page = buildWorkspacePreview({
    "other.html": "secondary page",
    "index.html": "<html><head><style>body{margin:0}</style></head><body><script>init()</script></body></html>",
    "styles.css": "body{color:red}",
    "extra.css": "body{color:blue}",
    "script.js": "first()",
    "extra.js": "second('$&')",
  });
  assert.ok(!page.includes("secondary page"));
  for (const part of ["margin:0", "color:red", "color:blue", "init()", "first()", "second('$&')"]) {
    assert.ok(page.includes(part), part);
  }
  assert.ok(page.indexOf("color:red") < page.indexOf("color:blue"));
  assert.ok(page.indexOf("first()") < page.indexOf("second("));
});

test("draft snapshots preserve empty and extra files without resurrecting deleted templates", () => {
  const files = { "main.html": "", "extra.js": "log()", "test.css": "" };
  const draft = { sourceFiles: workspaceSnapshot(files) };
  assert.deepEqual(workspaceSnapshot(recoverWorkspace({ "deleted.js": "" }, draft)), draft.sourceFiles);
  assert.throws(() => recoverWorkspace({}, { sourceFiles: [draft.sourceFiles[0], draft.sourceFiles[0]] }));
  assert.throws(() => recoverWorkspace({}, { sourceFiles: [{ filename: "missing.js" }] }));
  assert.throws(() => recoverWorkspace({}, { status: "Submitted" }));
});

test("legacy recovery replaces only primary sources and keeps other templates", () => {
  const template = { "alt.html": "other", "main.html": "start", "more.css": "css" };
  assert.equal(recoverWorkspace(template, null), template);
  assert.deepEqual(recoverWorkspace(template, { status: "Draft", htmlCode: "", jsCode: "work" }),
    { "alt.html": "other", "main.html": "", "more.css": "css", "script.js": "work" });
});

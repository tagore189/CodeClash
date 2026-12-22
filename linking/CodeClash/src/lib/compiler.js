// Pure helpers for the compiler workspace. Extracted from Compiler.jsx so they
// can be regression-tested without a DOM or a live backend.

const LEVELS = ["Beginner", "Intermediate", "Advanced"];

// Display-only countdown. Deadlines and participation remain server-enforced.
export function formatTimeRemaining(endTime) {
  if (!endTime) return "No deadline";
  const total = new Date(endTime).getTime() - Date.now();
  if (total <= 0) return "0d 0h 0m 0s";
  const seconds = Math.floor((total / 1000) % 60);
  const minutes = Math.floor((total / 1000 / 60) % 60);
  const hours = Math.floor((total / (1000 * 60 * 60)) % 24);
  const days = Math.floor(total / (1000 * 60 * 60 * 24));
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

export function isCompetitionEnded(endTime) {
  if (!endTime) return false;
  return new Date(endTime).getTime() <= Date.now();
}

export function computeDraftState({ submitted, draftState }) {
  if (submitted) return "Submitted";
  return draftState || "No edits";
}

// Prefer index/main HTML, then CSS, then JS, then any file.
export function getPreferredFile(files) {
  if (!files || typeof files !== "object") return null;
  const names = Object.keys(files);
  if (names.length === 0) return null;
  const pick = (predicate) => names.find(predicate);
  const htmlFiles = names.filter((f) => f.endsWith(".html"));
  const cssFiles = names.filter((f) => f.endsWith(".css"));
  const jsFiles = names.filter((f) => f.endsWith(".js") || f.endsWith(".ts"));
  return (
    pick((f) => f.includes("index") || f.includes("main")) ||
    htmlFiles[0] ||
    cssFiles[0] ||
    jsFiles[0] ||
    names[0]
  );
}

export function isCoreFile(file, files) {
  const names = Object.keys(files || {});
  if (names.length <= 1) return true;
  if (file.includes("index.") || file.includes("main.")) return true;
  if (file.endsWith(".html") && names.filter((f) => f.endsWith(".html")).length <= 1) return true;
  return false;
}

export function getDefaultContent(type) {
  const templates = {
    html: "<!DOCTYPE html>\n<html>\n<head>\n    <title>New Page</title>\n</head>\n<body>\n    <h1>New HTML File</h1>\n</body>\n</html>",
    css: "/* New CSS file */\nbody {\n    margin: 0;\n    padding: 0;\n}",
    js: "// New JavaScript file\nconsole.log('New JS file loaded');",
    ts: "// New TypeScript file\nconsole.log('New TS file loaded');",
    jsx: "import React from 'react';\n\nconst NewComponent = () => {\n    return (\n        <div>\n            <h1>New React Component</h1>\n        </div>\n    );\n};\n\nexport default NewComponent;",
    tsx: "import React from 'react';\n\nconst NewComponent: React.FC = () => {\n    return (\n        <div>\n            <h1>New React Component</h1>\n        </div>\n    );\n};\n\nexport default NewComponent;",
    json: "{\n    \"name\": \"new-file\",\n    \"version\": \"1.0.0\"\n}",
    md: "# New Markdown File\n\nThis is a new markdown file.",
    txt: "This is a new text file."
  };
  return templates[type] || `// New ${type} file`;
}

export function validateFileName(raw) {
  if (/[\\/\p{Cc}]/u.test(raw)) {
    return { ok: false, error: "Use a filename without folders or control characters." };
  }
  const lastDot = raw.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === raw.length - 1) {
    return { ok: false, error: "Include a valid extension like .html or .js" };
  }
  const baseName = raw.slice(0, lastDot).trim();
  const fileType = raw.slice(lastDot + 1).toLowerCase().trim();
  if (!baseName) {
    return { ok: false, error: "File name cannot be empty." };
  }
  const allowedTypes = ["html", "css", "js"];
  if (!allowedTypes.includes(fileType)) {
    return { ok: false, error: `Invalid file type! Allowed types: ${allowedTypes.join(", ")}` };
  }
  return { ok: true, baseName, fileType };
}

export { LEVELS };

// Legacy mirrors carry one primary source per language. Resolve names before
// values so an intentionally cleared primary file never falls back to another.
export function getSubmissionFiles(files) {
  const names = Object.keys(files || {});
  const pick = (candidates, preferred) =>
    candidates.find(name => preferred.some(part => name.includes(part))) ?? candidates[0];
  const html = pick(names.filter(name => name.endsWith(".html")), ["index", "main"]);
  const css = pick(names.filter(name => name.endsWith(".css")), ["index", "main", "style"]);
  const js = pick(names.filter(name => name.endsWith(".js") || name.endsWith(".ts")), ["index", "main", "script"]);
  const included = [html, css, js].filter(Boolean);
  return { html, css, js, excluded: names.filter(name => !included.includes(name)) };
}

export function selectCode(files = {}) {
  const { html, css, js } = getSubmissionFiles(files);
  return {
    htmlCode: files[html] ?? "",
    cssCode: files[css] ?? "",
    jsCode: files[js] ?? "",
  };
}

export function workspaceSnapshot(files) {
  return Object.entries(files).map(([filename, content]) => ({ filename, content }));
}

export function recoverWorkspace(template, draft) {
  if (draft === null) return template;
  if (Array.isArray(draft?.sourceFiles) && draft.sourceFiles.length) {
    const files = Object.create(null);
    for (const file of draft.sourceFiles) {
      if (!file?.filename || typeof file.filename !== "string" ||
          typeof file.content !== "string" || Object.hasOwn(files, file.filename)) {
        throw new Error("Incomplete draft");
      }
      files[file.filename] = file.content;
    }
    return files;
  }
  if (draft?.status !== "Draft" || draft.sourceFiles != null) throw new Error("Invalid draft");
  const files = { ...template };
  const primary = getSubmissionFiles(template);
  for (const [type, fallback] of [["html", "index.html"], ["css", "styles.css"], ["js", "script.js"]]) {
    const code = draft[type + "Code"];
    if (typeof code === "string" && (primary[type] || code)) files[primary[type] || fallback] = code;
  }
  return files;
}

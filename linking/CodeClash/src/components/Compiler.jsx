// src/components/Compiler.jsx
import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import axios from "axios";
import "../styles/CompilerWorkspace.css";
import API_BASES from "../api/apiConfig";
import { getChallengeById } from "../api/challenges";
import { csrfHeaders } from "../api/csrf";
import { createRealtimeSocket } from "../api/realtimeSocket";
import {
  getDefaultContent, getPreferredFile, isCoreFile, validateFileName, selectCode, getSubmissionFiles,
  isCompetitionEnded,
  computeDraftState,
} from "../lib/compiler";
import {
  WorkspaceToolbar,
  ChallengeInstructions,
  ChallengeReferencePanel,
  FileExplorer,
  EditorTabs,
  CodeEditor,
  PreviewPanel,
  SubmissionDialog,
  WorkspaceStatusBar,
} from "./compiler/index.js";

import { Alert } from "./ui/components";
const LEADER_API = `${API_BASES.leader}/submissions`;

export default function Compiler() {
  const { challengeId } = useParams();
  return <CompilerSession key={challengeId} challengeId={challengeId} />;
}

function CompilerSession({ challengeId }) {
  const [activeTab, setActiveTab] = useState("");
  const [files, setFiles] = useState({});
  const [roomError, setRoomError] = useState("");
  const [draftState, setDraftState] = useState("");
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [expired, setExpired] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [challengeLoadError, setChallengeLoadError] = useState("");
  const socketRef = useRef(null);
  const submitLock = useRef(false);
  const redirectTimer = useRef(null);
  const disposed = useRef(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  const [hasEdits, setHasEdits] = useState(false);
  const [pasteWarning, setPasteWarning] = useState(false);
  const [submissionPending, setSubmissionPending] = useState(false);
  const [submissionDialogOpen, setSubmissionDialogOpen] = useState(false);
  const [submissionResult, setSubmissionResult] = useState(null); // { type: "success"|"error", message }
  const [mobileTab, setMobileTab] = useState("editor");
  const [fileExplorerOpen, setFileExplorerOpen] = useState(() => window.innerWidth >= 1024);
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  const autoSaveTimeoutRef = useRef(null);
  const hasEditsRef = useRef(false);
  const previewTimeoutRef = useRef(null);
  const internalClipboardRef = useRef("");
  const pasteWarningTimeoutRef = useRef(null);

  const navigate = useNavigate();
  const location = useLocation();
  const selectedLevel =
    location.state?.level ||
    localStorage.getItem(`level_${challengeId}`) ||
    "Beginner";

  // Auth guard: require login to access the compiler
  useEffect(() => {
    const loggedIn = localStorage.getItem("loggedIn") === "true";
    if (!loggedIn) {
      alert("Please log in or sign up to join a challenge.");
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
      clearTimeout(autoSaveTimeoutRef.current);
      clearTimeout(pasteWarningTimeoutRef.current);
      clearTimeout(redirectTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!challenge?.end) return;
    const tick = () => {
      if (isCompetitionEnded(challenge.end)) {
        setExpired(true);
        clearInterval(timer);
      }
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  let storedUsername = localStorage.getItem("username");
  if (!storedUsername) {
    const email = localStorage.getItem("email");
    const derived =
      email && email.includes("@")
        ? email.split("@")[0]
        : `User-${Math.floor(Math.random() * 10000)}`;
    localStorage.setItem("username", derived);
    storedUsername = derived;
  }
  const username = storedUsername;
  const email = localStorage.getItem("email") || "";

  // Only enter the room once the challenge has loaded. Strict Mode may
  // dispose an effect while the authenticated socket factory is resolving.
  useEffect(() => {
    if (!challenge) return;
    let cancelled = false;
    let socket;
    function connected() {
      setRoomError("");
      setIsConnected(true);
      socket.emit("join-challenge", challengeId);
      setConnectionEpoch(epoch => epoch + 1);
    }
    function rejected(event) {
      setRoomError(event?.message || "Update rejected.");
      if (hasEditsRef.current) setDraftState("Update unconfirmed");
    }
    function disconnected() {
      clearTimeout(autoSaveTimeoutRef.current);
      setIsConnected(false);
      if (hasEditsRef.current) setDraftState("Local edits");
    }
    function connectionFailed() {
      disconnected();
      setRoomError("Unable to connect to live updates.");
    }
    function invalidate() {
      socket.close();
      localStorage.removeItem("loggedIn");
      localStorage.removeItem("token");
      navigate("/login", { replace: true });
    }
    createRealtimeSocket().then((client) => {
      if (cancelled) return client?.close();
      if (!client) return;
      socketRef.current = socket = client;
      socket.on("error-message", rejected);
      socket.on("connect", connected);
      socket.on("disconnect", disconnected);
      socket.on("connect_error", connectionFailed);
      socket.on("session-invalid", invalidate);
      if (socket.connected) connected();
    }).catch(() => { if (!cancelled) disconnected(); });
    return () => {
      cancelled = true;
      socketRef.current = null;
      socket?.off("error-message", rejected);
      socket?.off("connect", connected);
      socket?.off("disconnect", disconnected);
      socket?.off("connect_error", connectionFailed);
      socket?.off("session-invalid", invalidate);
      socket?.close();
    };
  }, [challenge, challengeId, navigate]);

  // Fetch challenge
  useEffect(() => {
    if (localStorage.getItem("loggedIn") !== "true") return;
    let cancelled = false;
    if (!sessionStorage.getItem("compilerStartedAt")) {
      sessionStorage.setItem("compilerStartedAt", new Date().toISOString());
    }
    const fetchChallenge = async () => {
      try {
        const challengeData = await getChallengeById(challengeId);
        if (cancelled) return;
        if (!challengeData || typeof challengeData !== "object") {
          setChallengeLoadError("This challenge could not be found.");
          return;
        }
        setChallengeLoadError("");

        if (
          challengeData.end &&
          new Date(challengeData.end).getTime() <= Date.now()
        ) {
          alert("❌ This competition has ended. You cannot participate anymore.");
          navigate("/prompt");
          return;
        }

        setChallenge(challengeData);
        if (challengeData.files && challengeData.files.length > 0) {
          const initialFiles = {};
          challengeData.files.forEach(
            (f) => (initialFiles[f.filename] = f.content ?? "")
          );
          setFiles(initialFiles);
          setActiveTab(Object.keys(initialFiles)[0]);
        } else {
          const defaultFiles = {
            "index.html": challengeData.htmlTemplate || "<!DOCTYPE html>\n<html>\n<head>\n    <title>Challenge</title>\n</head>\n<body>\n    <h1>Your Solution</h1>\n</body>\n</html>",
            "styles.css": challengeData.cssTemplate || "/* Your CSS styles here */\nbody {\n    font-family: Arial, sans-serif;\n    margin: 0;\n    padding: 20px;\n}",
            "script.js": challengeData.jsTemplate || "// Your JavaScript code here\nconsole.log('Challenge started');"
          };
          setFiles(defaultFiles);
          setActiveTab("index.html");
        }
      } catch {
        if (!cancelled) setChallengeLoadError("Unable to load this challenge. Please refresh and try again.");
      }
    };
    fetchChallenge();
    return () => { cancelled = true; };
  }, [challengeId, navigate]);

  // Construct iframe srcDoc dynamically
  const srcDoc = useMemo(() => {
    const htmlFiles = Object.keys(files).filter(f => f.endsWith('.html'));
    const cssFiles = Object.keys(files).filter(f => f.endsWith('.css'));
    const jsFiles = Object.keys(files).filter(f => f.endsWith('.js') || f.endsWith('.ts'));

    const mainHtmlFile = htmlFiles.find(f => f.includes('index') || f.includes('main')) || htmlFiles[0];

    if (!mainHtmlFile) {
      return `
        <!DOCTYPE html>
        <html lang="en">
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Preview</title>
            ${cssFiles.map(css => `<style>${files[css]}</style>`).join('\n')}
          </head>
          <body>
            <div id="preview-title" style="background: #f0f0f0; padding: 10px; font-weight: bold; margin-bottom: 10px;">Title: No Title</div>
            <h1>No HTML file found</h1>
            <p>Please create an HTML file to see the preview.</p>
            ${jsFiles.map(js => `<script>${files[js].replace(/<\/script>/g, '<\\/script>')}</script>`).join('\n')}
          </body>
        </html>
      `;
    }

    let htmlContent = files[mainHtmlFile];
    const titleMatch = htmlContent.match(/<title[^>]*>(.*?)<\/title>/i);
    const extractedTitle = titleMatch ? titleMatch[1].trim() : null;

    if (!htmlContent.includes('<!DOCTYPE html>') && !htmlContent.includes('<html')) {
      htmlContent = `
        <!DOCTYPE html>
        <html lang="en">
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Preview</title>
            ${cssFiles.map(css => `<style>${files[css]}</style>`).join('\n')}
          </head>
          <body>
            <div id="preview-title" style="background: #f0f0f0; padding: 10px; font-weight: bold; margin-bottom: 10px;">Title: ${extractedTitle || 'No Title'}</div>
            ${htmlContent}
            ${jsFiles.map(js => `<script>${files[js].replace(/<\/script>/g, '<\\/script>')}</script>`).join('\n')}
          </body>
        </html>
      `;
    } else {
      const cssInjection = cssFiles.map(css => `<style>${files[css]}</style>`).join('\n');
      const jsInjection = jsFiles.map(js => `<script>${files[js].replace(/<\/script>/g, '<\\/script>')}</script>`).join('\n');

      if (cssInjection && !htmlContent.includes('<style>')) {
        htmlContent = htmlContent.replace('</head>', `${cssInjection}\n</head>`);
      }

      if (jsInjection && !htmlContent.includes('<script>')) {
        htmlContent = htmlContent.replace('</body>', `${jsInjection}\n</body>`);
      }

      const titleDisplay = `<div id="preview-title" style="background: #f0f0f0; padding: 10px; font-weight: bold; margin-bottom: 10px;">Title: ${extractedTitle || 'No Title'}</div>`;
      if (!htmlContent.includes('<body>')) {
        htmlContent = htmlContent.replace(/(<html[^>]*>)/i, `$1\n  <body>\n    ${titleDisplay}\n`).replace(/(<\/html>)/i, `\n  </body>\n$1`);
      } else {
        htmlContent = htmlContent.replace(/(<body[^>]*>)/i, `$1\n    ${titleDisplay}`);
      }
    }

    return htmlContent;
  }, [files]);

  // Keep edits in memory across disconnections. On every reconnect, replay
  // the latest edited snapshot (never the untouched initial challenge files).
  // The protocol has no persistence acknowledgment, so this is best-effort.
  const updateFiles = (updatedFiles) => {
    hasEditsRef.current = true;
    setHasEdits(true);
    setFiles(updatedFiles);
    setDraftState("Local edits");
  };

  useEffect(() => {
    if (!hasEdits || !isConnected || !challenge || expired || submitted || submissionPending) return;
    const timer = setTimeout(() => {
      const socket = socketRef.current;
      if (!socket?.connected || isCompetitionEnded(challenge.end) || submitLock.current) return;
      socket.emit("code-update", {
        challengeId,
        userId: localStorage.getItem("userId"),
        username,
        ...selectCode(files),
        level: selectedLevel,
      });
      setDraftState("Update sent (unconfirmed)");
    }, 1000);
    autoSaveTimeoutRef.current = timer;
    return () => clearTimeout(timer);
  }, [hasEdits, isConnected, connectionEpoch, challenge, challengeId, files, username, selectedLevel,
    expired, submitted, submissionPending]);

  // Submit
  const handleSubmit = () => {
    if (submitLock.current || isCompetitionEnded(challenge?.end)) return;
    if (!challenge) {
      alert("❌ Challenge not loaded yet!");
      return;
    }

    const contestId = challenge._id || challenge.id;

    if (!contestId || contestId === 'null' || contestId === null) {
      alert("❌ Invalid challenge ID. Please refresh the page and try again.");
      return;
    }

    if (!username || username === 'null' || username === null) {
      alert("❌ Username is required. Please log in again.");
      return;
    }

    setSubmissionResult(null);
    setSubmissionDialogOpen(true);
  };

  useEffect(() => {
    if (!isConnected || !challenge || expired || submitted || submissionPending) return;
    previewTimeoutRef.current = setTimeout(() => {
      const socket = socketRef.current;
      if (socket?.connected && !submitLock.current && !isCompetitionEnded(challenge.end)) socket.emit("preview-update", {
        challengeId, userId: localStorage.getItem("userId"), username, previewHtml: srcDoc,
      });
    }, 2000);
    return () => clearTimeout(previewTimeoutRef.current);
  }, [isConnected, connectionEpoch, challenge, challengeId, username, srcDoc, expired, submitted, submissionPending]);

  const handleConfirmSubmit = async () => {
    if (submitLock.current || isCompetitionEnded(challenge.end) ||
        localStorage.getItem("loggedIn") !== "true") return;
    submitLock.current = true;
    clearTimeout(autoSaveTimeoutRef.current);
    clearTimeout(previewTimeoutRef.current);
    setSubmissionResult(null);
    setSubmissionPending(true);
    const contestId = challenge._id || challenge.id;
    const { htmlCode, cssCode, jsCode } = selectCode(files);
    const startedAt = sessionStorage.getItem("compilerStartedAt");

    const submissionPayload = {
      userId: null,
      username: username,
      email: email || null,
      contestId: contestId,
      htmlCode: htmlCode || "",
      cssCode: cssCode || "",
      jsCode: jsCode || "",
      level: selectedLevel || "Beginner",
      startedAt: startedAt || new Date().toISOString(),
    };

    try {
      await axios.post(LEADER_API, submissionPayload, {
        headers: {
          'Content-Type': 'application/json',
          ...(await csrfHeaders()),
        },
        withCredentials: true,
        timeout: 10000,
      });

      if (disposed.current) return;
      clearTimeout(autoSaveTimeoutRef.current);
      setSubmitted(true);
      setSubmissionResult({ type: "success", message: "Code submitted successfully!" });
      setSubmissionDialogOpen(false);
      redirectTimer.current = setTimeout(() => navigate("/leaderboard"), 1000);
    } catch (err) {
      submitLock.current = false;
      const status = err.response?.status;
      let errorMessage = "Failed to submit code";
      if (status === 500) {
        errorMessage = "The server could not process your submission. Please try again.";
      } else if (status === 422) {
        errorMessage = "This competition has ended.";
      } else if (status === 400) {
        errorMessage = err.response?.data?.message || "Please check your submission data.";
      } else if (status === 401) {
        errorMessage = "Unauthorized. Please log in again.";
      } else if (status === 403) {
        errorMessage = "You do not have permission to submit this solution.";
      } else if (status === 404) {
        errorMessage = "This challenge is no longer available.";
      } else if (status === 409) {
        errorMessage = err.response?.data?.message || "Submission changed concurrently. Check your result or retry.";
      } else if (status === 429) {
        errorMessage = "Too many requests. Please wait before submitting again.";
      } else if (err.code === 'ECONNREFUSED') {
        errorMessage = "Cannot connect to the server. Please try again later.";
      } else if (err.code === 'TIMEOUT' || err.code === 'ECONNABORTED') {
        errorMessage = "Request timed out. Please try again.";
      }

      setSubmissionResult({ type: "error", message: errorMessage });
    }

    setSubmissionPending(false);
  };

  // Add file
  const handleAddFile = () => {
    const input = prompt(
      "Enter filename with extension (e.g., index.html). Allowed: html, css, js. Only one primary file per language is submitted; additional files are not included."
    );
    if (!input) return;
    const { ok, error, baseName, fileType } = validateFileName(input.trim());
    if (!ok) return alert(error);

    let fileName = `${baseName}.${fileType}`;
    let counter = 1;
    while (Object.hasOwn(files, fileName)) {
      fileName = `${baseName}_${counter}.${fileType}`;
      counter++;
    }

    updateFiles({ ...files, [fileName]: getDefaultContent(fileType) });
    setActiveTab(fileName);
    setMobileTab("editor");
  };

  const handleRemoveFile = (file) => {
    if (isCoreFile(file, files) || !window.confirm(`Delete ${file}?`)) return;
    const remaining = { ...files };
    delete remaining[file];
    updateFiles(remaining);
    if (activeTab === file) setActiveTab(getPreferredFile(remaining));
  };

  // Anti-cheat: block external paste
  const handleEditorCopy = (e) => {
    const textarea = e.target;
    const selected = textarea.value.substring(textarea.selectionStart, textarea.selectionEnd);
    if (selected) {
      internalClipboardRef.current = selected;
    }
  };

  const handleEditorPaste = (e) => {
    const pastedText = e.clipboardData.getData("text/plain");

    if (pastedText && pastedText !== internalClipboardRef.current) {
      e.preventDefault();
      setPasteWarning(true);
      if (pasteWarningTimeoutRef.current) {
        clearTimeout(pasteWarningTimeoutRef.current);
      }
      pasteWarningTimeoutRef.current = setTimeout(() => setPasteWarning(false), 3000);
      return;
    }
  };

  const handleContextMenu = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setPasteWarning(true);
    if (pasteWarningTimeoutRef.current) {
      clearTimeout(pasteWarningTimeoutRef.current);
    }
    pasteWarningTimeoutRef.current = setTimeout(() => setPasteWarning(false), 3000);
  };

  if (challengeLoadError) return <Alert tone="error">{challengeLoadError}</Alert>;
  if (!challenge) return <p className="cc-empty" role="status">Loading challenge...</p>;

  const locked = submitted || submissionPending || expired;
  const image = challenge.sampleImage || challenge.image;
  const selectFile = (name) => {
    setActiveTab(name);
    setMobileTab("editor");
  };

  return (
    <main className="cc-workspace" data-view={mobileTab}>
      <WorkspaceToolbar
        title={challenge.title || "Challenge"}
        difficulty={challenge.difficulty || selectedLevel}
        endTime={challenge.end}
        isConnected={isConnected}
        isEnded={expired}
        onSubmit={handleSubmit}
        pending={submissionPending}
        submitted={submitted}
      />
      {roomError && !submitted && <Alert tone="error">{roomError}</Alert>}
      {submitted && <Alert tone="success">{submissionResult.message}</Alert>}
      <div className="cc-workspace-actions">
        <ChallengeInstructions description={challenge.description} isOpen={instructionsOpen}
          onToggle={() => setInstructionsOpen(!instructionsOpen)} />
        {image && <ChallengeReferencePanel imageUrl={image} title={challenge.title} />}
        <nav className="cc-mobile-tabs" aria-label="Workspace view">
          {["editor", "preview"].map((view) => (
            <button key={view} className="cc-mobile-tab" aria-pressed={mobileTab === view}
              onClick={() => setMobileTab(view)}>{view === "editor" ? "Editor" : "Preview"}</button>
          ))}
        </nav>
      </div>
      <div className="cc-workspace-body">
        <FileExplorer files={files} activeTab={activeTab} onSelectFile={selectFile}
          onAddFile={handleAddFile} onRemoveFile={handleRemoveFile} disabled={locked}
          isOpen={fileExplorerOpen} onToggle={() => setFileExplorerOpen(!fileExplorerOpen)} />
        <div className="cc-editor-preview">
          <section className="cc-editor-panel" aria-label="Editor">
            <EditorTabs files={files} activeTab={activeTab} onSelectFile={selectFile} />
            <CodeEditor key={activeTab} onCursor={setCursor}
              value={files[activeTab] || ""}
              onChange={(value) => updateFiles({ ...files, [activeTab]: value })}
              activeTab={activeTab}
              onPaste={handleEditorPaste}
              onCopy={handleEditorCopy}
              onCut={handleEditorCopy}
              onContextMenu={handleContextMenu}
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              disabled={locked}
            />
          </section>
          <PreviewPanel document={srcDoc} />
        </div>
      </div>
      <WorkspaceStatusBar activeTab={activeTab} cursor={cursor} level={selectedLevel} fileCount={Object.keys(files).length}
        draftState={computeDraftState({ submitted, draftState })} />
      <SubmissionDialog
        open={submissionDialogOpen}
        onClose={() => setSubmissionDialogOpen(false)}
        onConfirm={handleConfirmSubmit}
        pending={submissionPending}
        error={submissionResult?.type === "error" ? submissionResult.message : null}
        isLoggedIn={localStorage.getItem("loggedIn") === "true"}
        challengeEnded={expired}
        excludedFiles={getSubmissionFiles(files).excluded}
      />
      {pasteWarning && (
        <div className="cc-paste-warning-toast" role="alert">
          External paste is not allowed during the challenge!
        </div>
      )}
    </main>
  );
}

import { useState, useEffect } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import axios from "axios";
import "../styles/compiler.css";
import Header from "../Shared/Header";
import API_BASES from "../api/apiConfig";
import { getChallengeById } from "../api/challenges";

// Backend URLs
const HOST_API = `${API_BASES.host}/challenges`; // Host DB for challenges
const LEADER_API = `${API_BASES.leader}/submissions`; // Leader DB for submissions

export default function Compiler() {
  const [activeTab, setActiveTab] = useState("index.html");
  const [files, setFiles] = useState({
    "index.html": "<h1>Hello CODECLASH!</h1>",
    "script.js": "console.log('Hello from JS');",
    "styles.css": "h1 { color: cyan; text-align: center; }",
  });
  const [fullPreview, setFullPreview] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [challenge, setChallenge] = useState(null);

  const navigate = useNavigate();
  const { challengeId } = useParams();
  const location = useLocation();
  const selectedLevel = location.state?.level || "Beginner";
  let storedUsername = localStorage.getItem("username");
  if (!storedUsername) {
    const email = localStorage.getItem("email");
    const derived = email && email.includes("@") ? email.split("@")[0] : `User-${Math.floor(Math.random() * 10000)}`;
    localStorage.setItem("username", derived);
    storedUsername = derived;
  }
  const username = storedUsername;
  const email = localStorage.getItem("email") || "";

  // ✅ Fetch challenge by ID (from host DB)
  useEffect(() => {
    // mark when user started the compiler session
    if (!sessionStorage.getItem("compilerStartedAt")) {
      sessionStorage.setItem("compilerStartedAt", new Date().toISOString());
    }
    const fetchChallenge = async () => {
      try {
        const challengeData = await getChallengeById(challengeId);
        if (!challengeData || typeof challengeData !== "object") {
          console.error("Challenge not found for id:", challengeId);
          return;
        }
        setChallenge(challengeData);

        // If backend provides starter files, load them
        if (challengeData.files && challengeData.files.length > 0) {
          const initialFiles = {};
          challengeData.files.forEach((f) => (initialFiles[f.filename] = f.content));
          setFiles(initialFiles);
          setActiveTab(Object.keys(initialFiles)[0]);
        }
      } catch (err) {
        console.error("❌ Failed to fetch challenge:", err);
      }
    };
    fetchChallenge();
  }, [challengeId]);

  // ✅ Construct iframe srcDoc
  const srcDoc = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        ${Object.keys(files)
          .filter((f) => f.endsWith(".css"))
          .map((css) => `<style>${files[css]}</style>`)
          .join("\n")}
      </head>
      <body>
        ${Object.keys(files)
          .filter((f) => f.endsWith(".html"))
          .map((html) => files[html])
          .join("\n")}
        ${Object.keys(files)
          .filter((js) => js.endsWith(".js"))
          .map(
            (js) =>
              `<script>${files[js].replace(/<\/script>/g, "<\\/script>")}</script>`
          )
          .join("\n")}
      </body>
    </html>
  `;

  // ✅ Submit code to Leader DB
  const handleSubmit = async () => {
    if (!challenge) {
      alert("❌ Challenge not loaded yet!");
      return;
    }

    const codeBundle = Object.keys(files)
      .map((filename) => `/* ${filename} */\n${files[filename]}`)
      .join("\n\n");

    const filesMap = Object.keys(files).reduce((acc, filename) => {
      acc[filename] = files[filename];
      return acc;
    }, {});

    // Backend expects userId/username, contestId, htmlCode, cssCode, jsCode
    const token = localStorage.getItem("token");
    let userId = null;
    
    // Extract userId from JWT token
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        userId = payload.id;
      } catch (e) {
        console.error("Error decoding token:", e);
      }
    }
    
    const contestId = challenge._id || challenge.id;
    const htmlCode = files["index.html"] || Object.entries(filesMap).find(([n]) => n.endsWith(".html"))?.[1] || "";
    const cssCode = files["styles.css"] || Object.entries(filesMap).find(([n]) => n.endsWith(".css"))?.[1] || "";
    const jsCode = files["script.js"] || Object.entries(filesMap).find(([n]) => n.endsWith(".js"))?.[1] || "";
    const startedAt = sessionStorage.getItem("compilerStartedAt");

    const submissionPayload = {
      userId,
      username,
      email,
      contestId,
      htmlCode,
      cssCode,
      jsCode,
      level: selectedLevel,
      startedAt,
    };

    try {
      await axios.post(LEADER_API, submissionPayload, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      setSubmitted(true);
      alert("✅ Code submitted successfully!");
      setTimeout(() => navigate("/leaderboard"), 1000);
    } catch (err) {
      const status = err.response?.status;
      const message = err.response?.data?.message || err.message;
      console.error("❌ Submission failed:", status, err.response?.data || err);
      alert(`Failed to submit code${status ? ` (HTTP ${status})` : ""}. ${message || "Try again."}`);
    }
  };

  // Add new file
  const handleAddFile = () => {
    const fileTypeInput = prompt("Enter file type: html, css, or js");
    if (!fileTypeInput) return;
    const fileType = fileTypeInput.toLowerCase();
    if (!["html", "css", "js"].includes(fileType)) {
      alert("❌ Invalid file type!");
      return;
    }

    const baseNameInput = prompt("Enter file name (without extension):");
    if (!baseNameInput) return;
    const baseName = baseNameInput.trim();
    if (!baseName) {
      alert("❌ File name cannot be empty.");
      return;
    }

    let fileName = `${baseName}.${fileType}`;
    let counter = 1;
    while (files[fileName]) {
      fileName = `${baseName}_${counter}.${fileType}`;
      counter++;
    }

    const defaultContent =
      fileType === "html"
        ? "<!-- New HTML file -->"
        : fileType === "css"
        ? "/* New CSS file */"
        : "// New JS file";

    setFiles((prevFiles) => ({ ...prevFiles, [fileName]: defaultContent }));
    setActiveTab(fileName);
  };

  // Remove file
  const handleRemoveFile = (file) => {
    if (["index.html", "styles.css", "script.js"].includes(file)) {
      alert("❌ Cannot remove core files!");
      return;
    }
    if (window.confirm(`Delete ${file}?`)) {
      setFiles((prevFiles) => {
        const updated = { ...prevFiles };
        delete updated[file];
        return updated;
      });
      if (activeTab === file) setActiveTab("index.html");
    }
  };

  return (
    <div className={`compiler-app ${fullPreview ? "full-preview" : ""}`}>
      {!fullPreview && (
        <>
          <Header />
          <main className="compiler-main">
            <div className="compiler-editor">
              <div className="editor-top">
                <button className="add-file-btn" onClick={handleAddFile}>
                  ➕ Add File
                </button>
                <button
                  className={`submit-btn ${submitted ? "submitted" : ""}`}
                  onClick={handleSubmit}
                  disabled={submitted}
                >
                  {submitted ? "✅ Submitted!" : "✅ Submit Code"}
                </button>
              </div>

              <div className="editor-body">
                <div className="file-list">
                  {Object.keys(files).map((file) => (
                    <div
                      key={file}
                      className={`file-item ${activeTab === file ? "active" : ""}`}
                    >
                      <span onClick={() => setActiveTab(file)}>{file}</span>
                      {!["index.html", "styles.css", "script.js"].includes(file) && (
                        <button
                          className="remove-file-btn"
                          onClick={() => handleRemoveFile(file)}
                          title="Remove File"
                        >
                          ✖
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="editor-panel">
                  <div className="tabs">
                    {Object.keys(files).map((file) => (
                      <div
                        key={file}
                        className={`tab ${activeTab === file ? "active" : ""}`}
                        onClick={() => setActiveTab(file)}
                      >
                        {file}
                      </div>
                    ))}
                  </div>
                  <textarea
                    className="code-area"
                    value={files[activeTab]}
                    onChange={(e) =>
                      setFiles((prev) => ({ ...prev, [activeTab]: e.target.value }))
                    }
                  />
                </div>
              </div>
            </div>

            <div className="compiler-preview">
              <div className="preview-header">
                <h2>Preview</h2>
                <button className="expand-btn" onClick={() => setFullPreview(true)}>
                  ⛶ Expand
                </button>
              </div>
              <iframe title="Preview" sandbox="allow-scripts" srcDoc={srcDoc}></iframe>
            </div>
          </main>
        </>
      )}

      {fullPreview && (
        <div className="overlay">
          <div className="full-preview-container">
            <button
              className="close-preview-btn"
              onClick={() => setFullPreview(false)}
            >
              ✖ Close Preview
            </button>
            <iframe
              title="Full Preview"
              sandbox="allow-scripts"
              srcDoc={srcDoc}
              style={{ flex: 1, width: "100%", border: "none" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

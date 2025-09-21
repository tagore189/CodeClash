import { useState, useEffect } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import axios from "axios";
import "../styles/compiler.css";
import Header from "../Shared/Header";
import API_BASES from "../api/apiConfig";
import { getChallengeById } from "../api/challenges";

// Backend URLs
const HOST_API = `${API_BASES.host}/challenges`; 
const LEADER_API = `${API_BASES.leader}/submissions`; 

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
  const selectedLevel =
    location.state?.level ||
    localStorage.getItem(`level_${challengeId}`) ||
    "Beginner";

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

  // ✅ Fetch challenge
  useEffect(() => {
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

        if (
          challengeData.end &&
          new Date(challengeData.end).getTime() <= Date.now()
        ) {
          alert("❌ This competition has ended. You cannot participate anymore.");
          navigate("/prompt");
          return;
        }

        if (challengeData.files && challengeData.files.length > 0) {
          const initialFiles = {};
          challengeData.files.forEach(
            (f) => (initialFiles[f.filename] = f.content)
          );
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
              `<script>${files[js].replace(
                /<\/script>/g,
                "<\\/script>"
              )}</script>`
          )
          .join("\n")}
      </body>
    </html>
  `;

  // ✅ Submit
  const handleSubmit = async () => {
    if (!challenge) {
      alert("❌ Challenge not loaded yet!");
      return;
    }

    const filesMap = Object.keys(files).reduce((acc, filename) => {
      acc[filename] = files[filename];
      return acc;
    }, {});

    const token = localStorage.getItem("token");
    let userId = null;

    if (token) {
      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        userId = payload.id;
      } catch (e) {
        console.error("Error decoding token:", e);
      }
    }

    const contestId = challenge._id || challenge.id;
    const htmlCode =
      files["index.html"] ||
      Object.entries(filesMap).find(([n]) => n.endsWith(".html"))?.[1] ||
      "";
    const cssCode =
      files["styles.css"] ||
      Object.entries(filesMap).find(([n]) => n.endsWith(".css"))?.[1] ||
      "";
    const jsCode =
      files["script.js"] ||
      Object.entries(filesMap).find(([n]) => n.endsWith(".js"))?.[1] ||
      "";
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
      alert(
        `Failed to submit code${
          status ? ` (HTTP ${status})` : ""
        }. ${message || "Try again."}`
      );
    }
  };

  // Add file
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
    <div
      className={`compiler-app-container ${fullPreview ? "full-preview" : ""}`}
    >
      {!fullPreview && (
        <>
          <Header />
          <main className="compiler-main-section">
            {/* Left Side: Editor */}
            <section className="compiler-editor">
              <div className="editor-header">
                <button className="btn add-file" onClick={handleAddFile}>
                  ➕ Add File
                </button>
                <button
                  className={`btn submit ${submitted ? "submitted" : ""}`}
                  onClick={handleSubmit}
                  disabled={submitted}
                >
                  {submitted ? "✅ Submitted!" : "✅ Submit Code"}
                </button>
              </div>

              <div className="editor-body">
                {/* File List */}
                <aside className="file-list">
                  {Object.keys(files).map((file) => (
                    <div
                      key={file}
                      className={`file-item ${
                        activeTab === file ? "active" : ""
                      }`}
                    >
                      <span onClick={() => setActiveTab(file)}>{file}</span>
                      {!["index.html", "styles.css", "script.js"].includes(
                        file
                      ) && (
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
                </aside>

                {/* Tabs + Editor */}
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
                    className="code-editor"
                    value={files[activeTab]}
                    onChange={(e) =>
                      setFiles((prev) => ({
                        ...prev,
                        [activeTab]: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            </section>

            {/* Right Side: Preview */}
            <section className="compiler-preview">
              <div className="preview-header">
                <h2>Preview</h2>
                <button
                  className="btn expand"
                  onClick={() => setFullPreview(true)}
                >
                  ⛶ Expand
                </button>
              </div>
              <iframe
                title="Preview"
                sandbox="allow-scripts"
                srcDoc={srcDoc}
              ></iframe>
            </section>
          </main>
        </>
      )}

      {/* Full Preview Overlay */}
      {fullPreview && (
        <div className="overlay">
          <div className="full-preview-container">
            <button
              className="btn close-preview"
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

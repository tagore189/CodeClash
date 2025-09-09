import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/compiler.css";
import Header from "../Shared/Header";
import { submitCode } from "../api/compiler";

export default function Compiler() {
  const [activeTab, setActiveTab] = useState("index.html");
  const [files, setFiles] = useState({
    "index.html": "<h1>Hello CODECLASH!</h1>",
    "script.js": "console.log('Hello from JS');",
    "styles.css": "h1 { color: cyan; text-align: center; }",
  });
  const [fullPreview, setFullPreview] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const navigate = useNavigate();

  const srcDoc = `
    <html>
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
          .filter((f) => f.endsWith(".js"))
          .map((js) => `<script>${files[js]}</script>`)
          .join("\n")}
      </body>
    </html>
  `;

const handleSubmit = async () => {
  try {
    const res = await submitCode(files, "currentUserId", "currentChallengeId");
    console.log("✅ Submitted:", res.data);
    setSubmitted(true);
    setTimeout(() => navigate("/leaderboard"), 1000);
  } catch (err) {
    console.error("❌ Submission failed:", err);
    alert("Failed to submit code. Try again.");
  }
};

  const handleAddFile = () => {
    const fileType = prompt("Enter file type: html, css, or js")?.toLowerCase();
    if (!["html", "css", "js"].includes(fileType)) {
      alert("❌ Invalid file type!");
      return;
    }

    const baseName = prompt("Enter file name (without extension):")?.trim();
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

    setFiles({ ...files, [fileName]: defaultContent });
    setActiveTab(fileName);
  };

  const handleRemoveFile = (file) => {
    if (["index.html", "styles.css", "script.js"].includes(file)) {
      alert("❌ You cannot remove core files!");
      return;
    }
    if (window.confirm(`Are you sure you want to delete ${file}?`)) {
      const updated = { ...files };
      delete updated[file];
      setFiles(updated);
      if (activeTab === file) {
        setActiveTab("index.html");
      }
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
                  ➕  Add File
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
                </div>

                <div className="editor-panel">
                  <div className="tabs">
                    {Object.keys(files).map((file) => (
                      <div
                        key={file}
                        className={`tab ${
                          activeTab === file ? "active" : ""
                        }`}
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
                      setFiles({ ...files, [activeTab]: e.target.value })
                    }
                  ></textarea>
                </div>
              </div>
            </div>

            <div className="compiler-preview">
              <div className="preview-header">
                <h2>Preview</h2>
                <button
                  className="expand-btn"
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
            ></iframe>
          </div>
        </div>
      )}
    </div>
  );
}
import { useState } from "react";
import "../styles/Compiler.css";

export default function App() {
  const [activeTab, setActiveTab] = useState("index.html");
  const [files, setFiles] = useState({
    "index.html": "<h1>Hello CODECLASH!</h1>",
    "script.js": "console.log('Hello from JS');",
    "styles.css": "h1 { color: cyan; text-align: center; }",
  });
  const [fullPreview, setFullPreview] = useState(false);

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

  const handleSubmit = () => {
    console.log("Submitted code:", files);
    alert("✅ Code submitted!");
  };

  const handleAddFile = () => {
    const fileType = prompt("Enter file type: html, css, or js").toLowerCase();
    if (!["html", "css", "js"].includes(fileType)) {
      alert("❌ Invalid file type!");
      return;
    }

    const newName = `${fileType}_file_${Date.now()}.${fileType}`;
    const defaultContent =
      fileType === "html"
        ? "<!-- New HTML file -->"
        : fileType === "css"
        ? "/* New CSS file */"
        : "// New JS file";

    setFiles({ ...files, [newName]: defaultContent });
    setActiveTab(newName);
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
    <div className={`app ${fullPreview ? "full-preview" : ""}`}>
      {!fullPreview && (
        <>
          {/* Header */}
          <header className="header">
            <div className="logo-section">
              <img src="/logo.jpg" alt="Logo" className="logo-image" />
              <h1>CODECLASH</h1>
            </div>
            <div className="header-icons">
              <button>🔔</button>
              <button>👤</button>
              <button>☰</button>
            </div>
          </header>
          <main className="main">
            <div className="editor">
              <div className="editor-top">
                <button className="add-file-btn" onClick={handleAddFile}>
                  ➕ Add File
                </button>
                <button className="submit-btn" onClick={handleSubmit}>
                  Submit Code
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
                      setFiles({ ...files, [activeTab]: e.target.value })
                    }
                  ></textarea>
                </div>
              </div>
            </div>
            <div className="preview">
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
          <footer className="footer">
            <a href="#">Contact Us</a>
            <a href="#">About Us</a>
            <a href="#">Terms and Conditions</a>
            <span>CODECLASH</span>
          </footer>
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
            ></iframe>
          </div>
        </div>
      )}
    </div>
  );
}


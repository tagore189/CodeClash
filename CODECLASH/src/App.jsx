import { useState, useEffect, useRef } from "react";
import axios from "axios";
import "./App.css"; // ✅ Import this

export default function App() {
  const [html, setHtml] = useState("<h1>Hello World</h1>");
  const [css, setCss] = useState("h1 { color: red; }");
  const [js, setJs] = useState("console.log('Hello from JS');");
  const [username, setUsername] = useState("user123");
  const iframeRef = useRef(null);

  const srcDoc = `
    <html>
      <head>
        <style>${css}</style>
      </head>
      <body>
        ${html}
        <script>${js}<\/script>
      </body>
    </html>
  `;

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (iframeRef.current) {
        iframeRef.current.srcdoc = srcDoc;
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [html, css, js]);

  const handleSubmit = async () => {
    try {
      await axios.post("http://localhost:3001/submit", {
        html,
        css,
        js,
        username,
        submittedAt: new Date().toISOString()
      });
      alert("✅ Code submitted successfully!");
    } catch (err) {
      console.error("Submission failed:", err);
      alert("❌ Submission failed.");
    }
  };

  return (
    <div className="app-container">
      <div className="header">
        <h1>🌐 HTML/CSS/JS Online Compiler</h1>
      </div>

      <div className="main-content">
        <div className="editor-section">
          <input
            className="input-field"
            placeholder="Enter your username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          <div className="editor-container">
            <div className="editor">
              <textarea
                value={html}
                onChange={(e) => setHtml(e.target.value)}
                placeholder="HTML"
              />
            </div>
            <div className="editor">
              <textarea
                value={css}
                onChange={(e) => setCss(e.target.value)}
                placeholder="CSS"
              />
            </div>
            <div className="editor">
              <textarea
                value={js}
                onChange={(e) => setJs(e.target.value)}
                placeholder="JavaScript"
              />
            </div>
          </div>
        </div>

        <div className="preview-section">
          <iframe
            ref={iframeRef}
            title="preview"
            sandbox="allow-scripts"
          />
        </div>
      </div>

      <div className="footer">
        <button onClick={handleSubmit}>✅ Submit Code</button>
      </div>
    </div>
  );
}
// This code is a simple online compiler for HTML, CSS, and JavaScript.
// It allows users to write code in text areas and see the live preview in an iframe.
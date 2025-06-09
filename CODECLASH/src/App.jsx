import { useState, useEffect, useRef } from "react";
import axios from "axios";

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
        <script>${js}</script>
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
    <div className="p-4 max-w-6xl mx-auto grid gap-4 font-sans">
      <h1 className="text-2xl font-bold mb-2">🌐 HTML/CSS/JS Online Compiler</h1>

      <input
        className="border p-2 rounded mb-4 w-full"
        placeholder="Enter your username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <textarea
          className="border p-2 rounded h-48"
          value={html}
          onChange={(e) => setHtml(e.target.value)}
          placeholder="HTML"
        />
        <textarea
          className="border p-2 rounded h-48"
          value={css}
          onChange={(e) => setCss(e.target.value)}
          placeholder="CSS"
        />
        <textarea
          className="border p-2 rounded h-48"
          value={js}
          onChange={(e) => setJs(e.target.value)}
          placeholder="JavaScript"
        />
      </div>

      {/* <button
        className="mt-4 px-4 py-2 bg-green-600 text-white rounded"
        onClick={handleSubmit}
      >
        ✅ Submit Code
      </button> */}

      <h2 className="text-lg font-semibold mt-6">🧪 Live Preview:</h2>
      <iframe
        ref={iframeRef}
        title="preview"
        sandbox="allow-scripts"
        className="w-full h-96 border rounded bg-white"
      />
    </div>
  );
}

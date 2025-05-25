import { useState, useEffect, useRef } from "react";
import axios from "axios";

export default function App() {
  const [html, setHtml] = useState("<h1>Hello World</h1>");
  const [css, setCss] = useState("h1 { color: red; }");
  const [js, setJs] = useState("console.log('Hello from JS');");
  const iframeRef = useRef(null);

  const srcDoc = `
    <html>
      <head>
        <style>${css}</style>
      </head>
      <body>
        ${html}
        <script>
          ${js}
        </script>
      </body>
    </html>
  `;

  useEffect(() => {
    const timeout = setTimeout(() => {
      const iframe = iframeRef.current;
      if (iframe) {
        iframe.srcdoc = srcDoc;
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [html, css, js]);

  const handleSubmit = async () => {
    try {
      await axios.post("http://localhost:3001/submit", {
        html,
        css,
        js,
        username: "user123"
      });
      alert("✅ Code submitted successfully!");
    } catch (err) {
      console.error("Submission failed:", err);
      alert("❌ Submission failed.");
    }
  };

  return (
    <div className="p-4 max-w-6xl mx-auto grid gap-4">
      <h1 className="text-xl font-bold">🛠️ HTML/CSS/JS Playground</h1>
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

      <h2 className="text-lg font-semibold mt-4">🧪 Preview:</h2>
      <iframe
        ref={iframeRef}
        title="preview"
        sandbox="allow-scripts allow-same-origin"
        className="w-full h-96 border rounded bg-white"
      />

      <button
        className="mt-4 px-4 py-2 bg-green-600 text-white rounded"
        onClick={handleSubmit}
      >
        ✅ Submit Code
      </button>
    </div>
  );
}

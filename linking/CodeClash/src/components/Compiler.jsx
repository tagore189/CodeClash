import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import axios from "axios";
import { io } from "socket.io-client";
import "../styles/compiler.css";
import Header from "../Shared/Header";
import API_BASES from "../api/apiConfig";
import { getChallengeById } from "../api/challenges";

// Backend URLs
const HOST_API = `${API_BASES.host}/challenges`; 
const LEADER_API = `${API_BASES.leader}/submissions`; 

export default function Compiler() {
  const [activeTab, setActiveTab] = useState("");
  const [files, setFiles] = useState({});
  const [fullPreview, setFullPreview] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [pasteWarning, setPasteWarning] = useState(false);
  const autoSaveTimeoutRef = useRef(null);
  const previewTimeoutRef = useRef(null);
  const internalClipboardRef = useRef("");
  const pasteWarningTimeoutRef = useRef(null);

  const navigate = useNavigate();
  const { challengeId } = useParams();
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

  // Set active tab dynamically when files change
  useEffect(() => {
    if (Object.keys(files).length > 0 && !activeTab) {
      // Prefer HTML files, then CSS, then JS, then any file
      const htmlFiles = Object.keys(files).filter(f => f.endsWith('.html'));
      const cssFiles = Object.keys(files).filter(f => f.endsWith('.css'));
      const jsFiles = Object.keys(files).filter(f => f.endsWith('.js') || f.endsWith('.ts'));
      
      const preferredFile = htmlFiles.find(f => f.includes('index')) || 
                           htmlFiles.find(f => f.includes('main')) || 
                           htmlFiles[0] ||
                           cssFiles.find(f => f.includes('index')) || 
                           cssFiles.find(f => f.includes('main')) || 
                           cssFiles[0] ||
                           jsFiles.find(f => f.includes('index')) || 
                           jsFiles.find(f => f.includes('main')) || 
                           jsFiles[0] ||
                           Object.keys(files)[0];
      
      if (preferredFile) {
        setActiveTab(preferredFile);
      }
    }
  }, [files, activeTab]);

  // Real-time preview updates with debouncing
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      // Force re-render of preview when files change
      if (Object.keys(files).length > 0) {
        // This will trigger the srcDoc to regenerate
        console.log("🔄 Preview updated with files:", Object.keys(files));
      }
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [files]);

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

  // Initialize WebSocket connection
  useEffect(() => {
    if (challengeId) {
      const token = localStorage.getItem("token");
      const newSocket = io({
        auth: token ? { token } : {},
      });
      
      newSocket.on('connect', () => {
        console.log('🔌 Connected to WebSocket server');
        setIsConnected(true);
        // Join the challenge room
        newSocket.emit('join-challenge', challengeId);
      });

      newSocket.on('disconnect', () => {
        console.log('🔌 Disconnected from WebSocket server');
        setIsConnected(false);
      });

      setSocket(newSocket);

      return () => {
        newSocket.close();
      };
    }
  }, [challengeId, navigate]);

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
        } else {
          // Create default files dynamically based on challenge requirements
          const defaultFiles = {
            "index.html": challengeData.htmlTemplate || "<!DOCTYPE html>\n<html>\n<head>\n    <title>Challenge</title>\n</head>\n<body>\n    <h1>Your Solution</h1>\n</body>\n</html>",
            "styles.css": challengeData.cssTemplate || "/* Your CSS styles here */\nbody {\n    font-family: Arial, sans-serif;\n    margin: 0;\n    padding: 20px;\n}",
            "script.js": challengeData.jsTemplate || "// Your JavaScript code here\nconsole.log('Challenge started');"
          };
          setFiles(defaultFiles);
          setActiveTab("index.html");
        }
      } catch (err) {
        console.error("❌ Failed to fetch challenge:", err);
      }
    };
    fetchChallenge();
  }, [challengeId, navigate]);

  // ✅ Construct iframe srcDoc dynamically
  const generateSrcDoc = () => {
    const htmlFiles = Object.keys(files).filter(f => f.endsWith('.html'));
    const cssFiles = Object.keys(files).filter(f => f.endsWith('.css'));
    const jsFiles = Object.keys(files).filter(f => f.endsWith('.js') || f.endsWith('.ts'));
    
    // Find the main HTML file (index.html, main.html, or first HTML file)
    const mainHtmlFile = htmlFiles.find(f => f.includes('index') || f.includes('main')) || htmlFiles[0];
    
    if (!mainHtmlFile) {
      // If no HTML file, create a basic structure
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
    
    // Use the main HTML file content
    let htmlContent = files[mainHtmlFile];
    
    // Extract the title from the HTML content
    const titleMatch = htmlContent.match(/<title[^>]*>(.*?)<\/title>/i);
    const extractedTitle = titleMatch ? titleMatch[1].trim() : null;
    
    // If the HTML doesn't have a complete structure, wrap it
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
      // Inject CSS and JS into existing HTML
      const cssInjection = cssFiles.map(css => `<style>${files[css]}</style>`).join('\n');
      const jsInjection = jsFiles.map(js => `<script>${files[js].replace(/<\/script>/g, '<\\/script>')}</script>`).join('\n');
      
      // Add CSS to head if not already present
      if (cssInjection && !htmlContent.includes('<style>')) {
        htmlContent = htmlContent.replace('</head>', `${cssInjection}\n</head>`);
      }
      
      // Add JS before closing body tag
      if (jsInjection && !htmlContent.includes('<script>')) {
        htmlContent = htmlContent.replace('</body>', `${jsInjection}\n</body>`);
      }
      
      // Inject the title display into the body
      const titleDisplay = `<div id="preview-title" style="background: #f0f0f0; padding: 10px; font-weight: bold; margin-bottom: 10px;">Title: ${extractedTitle || 'No Title'}</div>`;
      if (!htmlContent.includes('<body>')) {
        // If no body tag, add one with the title display
        htmlContent = htmlContent.replace(/(<html[^>]*>)/i, `$1\n  <body>\n    ${titleDisplay}\n`).replace(/(<\/html>)/i, `\n  </body>\n$1`);
      } else {
        // Insert after <body>
        htmlContent = htmlContent.replace(/(<body[^>]*>)/i, `$1\n    ${titleDisplay}`);
      }
    }
    
    return htmlContent;
  };
  
  const srcDoc = generateSrcDoc();

  // Auto-save function with debouncing
  const sendCodeUpdate = (updatedFiles) => {
    if (!socket || !isConnected || !challengeId) return;

    const htmlFiles = Object.entries(updatedFiles).filter(([name]) => name.endsWith('.html'));
    const cssFiles = Object.entries(updatedFiles).filter(([name]) => name.endsWith('.css'));
    const jsFiles = Object.entries(updatedFiles).filter(([name]) => name.endsWith('.js') || name.endsWith('.ts'));
    
    const htmlCode = htmlFiles.find(([name]) => name.includes('index') || name.includes('main'))?.[1] || 
                     htmlFiles[0]?.[1] || "";
    const cssCode = cssFiles.find(([name]) => name.includes('index') || name.includes('main') || name.includes('style'))?.[1] || 
                    cssFiles[0]?.[1] || "";
    const jsCode = jsFiles.find(([name]) => name.includes('index') || name.includes('main') || name.includes('script'))?.[1] || 
                   jsFiles[0]?.[1] || "";

    socket.emit('code-update', {
      challengeId,
      userId: localStorage.getItem('userId'),
      username,
      htmlCode,
      cssCode,
      jsCode,
      level: selectedLevel
    });
  };

  // Send preview update
  const sendPreviewUpdate = useCallback(() => {
    if (!socket || !isConnected || !challengeId) return;

    socket.emit('preview-update', {
      challengeId,
      userId: localStorage.getItem('userId'),
      username,
      previewHtml: srcDoc
    });
  }, [socket, isConnected, challengeId, username, srcDoc]);

  // Handle file changes with auto-save
  const handleFileChange = (fileName, newValue) => {
    setFiles((prev) => {
      const updatedFiles = { ...prev, [fileName]: newValue };
      
      // Clear existing timeout
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
      
      // Set new timeout for auto-save (debounced)
      autoSaveTimeoutRef.current = setTimeout(() => {
        sendCodeUpdate(updatedFiles);
      }, 1000); // 1 second delay
      
      return updatedFiles;
    });
  };

  // Auto-update preview with debouncing
  useEffect(() => {
    if (previewTimeoutRef.current) {
      clearTimeout(previewTimeoutRef.current);
    }
    
    previewTimeoutRef.current = setTimeout(() => {
      sendPreviewUpdate();
    }, 2000); // 2 second delay for preview updates

    return () => {
      if (previewTimeoutRef.current) {
        clearTimeout(previewTimeoutRef.current);
      }
    };
  }, [sendPreviewUpdate]);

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
    
    // Dynamic code extraction - find files by extension, not hardcoded names
    const htmlFiles = Object.entries(filesMap).filter(([name]) => name.endsWith('.html'));
    const cssFiles = Object.entries(filesMap).filter(([name]) => name.endsWith('.css'));
    const jsFiles = Object.entries(filesMap).filter(([name]) => name.endsWith('.js') || name.endsWith('.ts'));
    
    // Get the main files (prefer index/main files, fallback to first available)
    const htmlCode = htmlFiles.find(([name]) => name.includes('index') || name.includes('main'))?.[1] || 
                     htmlFiles[0]?.[1] || "";
    const cssCode = cssFiles.find(([name]) => name.includes('index') || name.includes('main') || name.includes('style'))?.[1] || 
                    cssFiles[0]?.[1] || "";
    const jsCode = jsFiles.find(([name]) => name.includes('index') || name.includes('main') || name.includes('script'))?.[1] || 
                   jsFiles[0]?.[1] || "";
    
    const startedAt = sessionStorage.getItem("compilerStartedAt");

    // Validate required fields
    console.log("🔍 Validation check:", {
      contestId,
      username,
      userId,
      email,
      challenge: challenge
    });

    if (!contestId || contestId === 'null' || contestId === null) {
      console.error("❌ Invalid contestId:", contestId);
      alert("❌ Invalid challenge ID. Please refresh the page and try again.");
      return;
    }

    if (!username || username === 'null' || username === null) {
      console.error("❌ Invalid username:", username);
      alert("❌ Username is required. Please log in again.");
      return;
    }

    const submissionPayload = {
      userId: userId || null,
      username: username,
      email: email || null,
      contestId: contestId,
      htmlCode: htmlCode || "",
      cssCode: cssCode || "",
      jsCode: jsCode || "",
      level: selectedLevel || "Beginner",
      startedAt: startedAt || new Date().toISOString(),
    };

    // Debug logging
    console.log("📤 Submitting payload:", {
      ...submissionPayload,
      htmlCode: htmlCode?.substring(0, 100) + "...",
      cssCode: cssCode?.substring(0, 100) + "...",
      jsCode: jsCode?.substring(0, 100) + "...",
    });
    console.log("🌐 API Endpoint:", LEADER_API);
    console.log("🔑 Has token:", !!token);
    console.log("📋 Full payload details:", {
      userId: submissionPayload.userId,
      username: submissionPayload.username,
      email: submissionPayload.email,
      contestId: submissionPayload.contestId,
      level: submissionPayload.level,
      startedAt: submissionPayload.startedAt
    });

    try {
      const response = await axios.post(LEADER_API, submissionPayload, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
        timeout: 10000, // 10 second timeout
      });
      
      console.log("✅ Submission successful:", response.data);
      setSubmitted(true);
      alert("✅ Code submitted successfully!");
      setTimeout(() => navigate("/leaderboard"), 1000);
    } catch (err) {
      const status = err.response?.status;
      const message = err.response?.data?.message || err.message;
      const errorData = err.response?.data;
      
      console.error("❌ Submission failed:", {
        status,
        message,
        errorData,
        config: err.config,
        fullError: err
      });
      
      // Log the full error response for debugging
      console.error("🔍 Full error response:", err.response?.data);
      console.error("🔍 Error status:", err.response?.status);
      console.error("🔍 Error headers:", err.response?.headers);
      
      // More detailed error message
      let errorMessage = "Failed to submit code";
      if (status === 500) {
        errorMessage = "Server error (500). Please check if the backend server is running and try again.";
      } else if (status === 400) {
        errorMessage = "Bad request. Please check your submission data.";
      } else if (status === 401) {
        errorMessage = "Unauthorized. Please log in again.";
      } else if (status === 404) {
        errorMessage = "API endpoint not found. Please check the server configuration.";
      } else if (err.code === 'ECONNREFUSED') {
        errorMessage = "Cannot connect to server. Please ensure the backend is running on localhost:5000";
      } else if (err.code === 'TIMEOUT') {
        errorMessage = "Request timed out. Please try again.";
      }
      
      alert(`${errorMessage}${status ? ` (HTTP ${status})` : ""}. ${message || ""}`);
    }
  };

  // Add file
  const handleAddFile = () => {
    // Ask once for full filename with extension
    const input = prompt(
      "Enter filename with extension (e.g., index.html). Allowed: html, css, js"
    );
    if (!input) return;
    const raw = input.trim();
    // Validate presence of extension
    const lastDot = raw.lastIndexOf(".");
    if (lastDot <= 0 || lastDot === raw.length - 1) {
      alert("❌ Invalid file type. Please include a valid extension like .html or .js");
      return;
    }
    const baseName = raw.slice(0, lastDot).trim();
    const fileType = raw.slice(lastDot + 1).toLowerCase().trim();
    if (!baseName) {
      alert("❌ File name cannot be empty.");
      return;
    }

    // Allowed types
    const allowedTypes = ["html", "css", "js"];
    if (!allowedTypes.includes(fileType)) {
      alert(`❌ Invalid file type! Allowed types: ${allowedTypes.join(", ")}`);
      return;
    }

    // Ensure unique filename
    let fileName = `${baseName}.${fileType}`;
    let counter = 1;
    while (files[fileName]) {
      fileName = `${baseName}_${counter}.${fileType}`;
      counter++;
    }

    // Dynamic default content based on file type
    const getDefaultContent = (type) => {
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
    };

    const defaultContent = getDefaultContent(fileType);

    setFiles((prevFiles) => ({ ...prevFiles, [fileName]: defaultContent }));
    setActiveTab(fileName);
  };

  // Remove file
  const handleRemoveFile = (file) => {
    // Dynamic core files detection - check if it's the first file or has specific patterns
    const isCoreFile = Object.keys(files).length <= 1 || 
                      file.includes('index.') || 
                      file.includes('main.') ||
                      (file.endsWith('.html') && Object.keys(files).filter(f => f.endsWith('.html')).length <= 1);
    
    if (isCoreFile) {
      alert("❌ Cannot remove core files! You need at least one file in your project.");
      return;
    }
    
    if (window.confirm(`Delete ${file}?`)) {
      setFiles((prevFiles) => {
        const updated = { ...prevFiles };
        delete updated[file];
        return updated;
      });
      
      // Set active tab to the first available file
      const remainingFiles = Object.keys(files).filter(f => f !== file);
      if (remainingFiles.length > 0) {
        setActiveTab(remainingFiles[0]);
      }
    }
  };

  // ─── Anti-cheat: block external paste ───────────────────────────────
  const handleEditorCopy = (e) => {
    // Track what the user copies/cuts within the editor
    const textarea = e.target;
    const selected = textarea.value.substring(textarea.selectionStart, textarea.selectionEnd);
    if (selected) {
      internalClipboardRef.current = selected;
    }
  };

  const handleEditorPaste = (e) => {
    const pastedText = e.clipboardData.getData("text/plain");

    // Allow paste only if it matches what was copied internally
    if (pastedText && pastedText !== internalClipboardRef.current) {
      e.preventDefault();

      // Show warning toast
      setPasteWarning(true);
      if (pasteWarningTimeoutRef.current) {
        clearTimeout(pasteWarningTimeoutRef.current);
      }
      pasteWarningTimeoutRef.current = setTimeout(() => setPasteWarning(false), 3000);

      console.warn("⚠️ External paste blocked");
      return;
    }
    // If it matches internal clipboard, allow the paste (default behaviour)
  };

  const handleContextMenu = (e) => {
    // Disable right-click on the editor to prevent paste via context menu
    e.preventDefault();
  };

  // Block drag-and-drop of text from outside
  const handleDrop = (e) => {
    e.preventDefault();
    setPasteWarning(true);
    if (pasteWarningTimeoutRef.current) {
      clearTimeout(pasteWarningTimeoutRef.current);
    }
    pasteWarningTimeoutRef.current = setTimeout(() => setPasteWarning(false), 3000);
  };

  return (
    <div
      className={`compiler-app-container ${fullPreview ? "full-preview" : ""}`}
    >
      {!fullPreview && (
        <>
          <Header />
          
          {/* Challenge Title and Sample Image Section */}
          <div className="challenge-info-section">
            <div className="challenge-title-container">
              <h1 className="challenge-title">
                {challenge?.title || "Challenge"}
              </h1>
              <div className="challenge-level">
                Level: {selectedLevel}
                <span className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`}>
                </span>
              </div>
            </div>
            
            {challenge?.sampleImage && (
              <div className="sample-image-container">
                <h3>Sample Reference</h3>
                <div className="sample-image-wrapper">
                  <img 
                    src={challenge.sampleImage} 
                    alt="Sample reference for the challenge"
                    className="sample-image"
                  />
                </div>
              </div>
            )}
          </div>
          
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
                      {(() => {
                        // Dynamic core file detection
                        const isCoreFile = Object.keys(files).length <= 1 || 
                                          file.includes('index.') || 
                                          file.includes('main.') ||
                                          (file.endsWith('.html') && Object.keys(files).filter(f => f.endsWith('.html')).length <= 1);
                        return !isCoreFile && (
                          <button
                            className="remove-file-btn"
                            onClick={() => handleRemoveFile(file)}
                            title="Remove File"
                          >
                            ✖
                          </button>
                        );
                      })()}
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
                      handleFileChange(activeTab, e.target.value)
                    }
                    onPaste={handleEditorPaste}
                    onCopy={handleEditorCopy}
                    onCut={handleEditorCopy}
                    onContextMenu={handleContextMenu}
                    onDrop={handleDrop}
                    onDragOver={(e) => e.preventDefault()}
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

      {/* Anti-cheat paste warning toast */}
      {pasteWarning && (
        <div className="paste-warning-toast">
          <span className="paste-warning-icon">⚠️</span>
          <span>External paste is not allowed during the challenge!</span>
        </div>
      )}
    </div>
  );
}

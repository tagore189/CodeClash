import { useState, useEffect } from "react";
import { Eye, Pencil, Users, Award, RefreshCcw, Trophy } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import "../styles/Monitor.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getSubmissions, gradeSubmission } from "../api/leaderboard";

export default function Monitor() {
  const [submissions, setSubmissions] = useState([]);
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("All Levels");
  const [editingId, setEditingId] = useState(null);
  const [editScore, setEditScore] = useState("");
  const [loading, setLoading] = useState(true);
  const [viewingSubmission, setViewingSubmission] = useState(null);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [socket, setSocket] = useState(null);
  const [liveParticipants, setLiveParticipants] = useState({});
  const [activeTab, setActiveTab] = useState('html');
  const [fullPreview, setFullPreview] = useState(false);

  const navigate = useNavigate();
  const { challengeId } = useParams(); // Get challenge ID from URL

  useEffect(() => {
    const newSocket = io();
    newSocket.on('connect', () => {
      console.log('🔌 Monitor connected to WebSocket server');
    });
    newSocket.on('participant-code-update', (data) => {
      setLiveParticipants(prev => ({
        ...prev,
        [data.userId]: {
          ...prev[data.userId],
          ...data,
          lastUpdate: new Date().toISOString()
        }
      }));
    });
    newSocket.on('participant-preview-update', (data) => {
      setLiveParticipants(prev => ({
        ...prev,
        [data.userId]: {
          ...prev[data.userId],
          previewHtml: data.previewHtml,
          previewUpdate: new Date().toISOString()
        }
      }));
    });
    setSocket(newSocket);
    return () => {
      newSocket.close();
    };
  }, []);

  const fetchSubmissions = async () => {
    try {
      const data = await getSubmissions();
      console.log("📥 Fetched submissions:", data);
      console.log("📋 First submission sample:", data[0]);
      setSubmissions(data);
      setLoading(false);
    } catch (err) {
      console.error("❌ Error fetching submissions:", err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmissions();
    const interval = setInterval(fetchSubmissions, 10000);
    return () => clearInterval(interval);
  }, []);

  const totalUsers = submissions.length;
  const completed = submissions.filter((u) => u.score !== null).length;
  const avgScore =
    (submissions.reduce((acc, u) => acc + (u.score || 0), 0) / completed || 0).toFixed(1);

  const handleStartEditing = (userId, currentScore) => {
    setEditingId(userId);
    setEditScore(currentScore ?? 0);
  };

  const handleSaveScore = async (userId) => {
    try {
      await gradeSubmission(userId, parseInt(editScore, 10));
      fetchSubmissions();
    } catch (err) {
      alert("Failed to save score.");
    } finally {
      setEditingId(null);
    }
  };

  const handleViewCode = (submission) => {
    setViewingSubmission(submission);
    setShowCodeModal(true);
    setActiveTab('html');
    // Prevent body scroll
    document.body.classList.add('modal-open');
  };

  const getLiveParticipantData = (submission) => {
    const userId = submission._id || submission.id;
    return liveParticipants[userId] || null;
  };

  const handleCloseModal = () => {
    setShowCodeModal(false);
    setViewingSubmission(null);
    // Re-enable body scroll
    document.body.classList.remove('modal-open');
  };

  const normalizedSubmissions = submissions
    .filter((s) => {
      // Filter by challenge ID if provided in URL
      if (challengeId) {
        const submissionChallengeId = s.challengeId || s.contest?._id || s.contestId;
        return submissionChallengeId === challengeId;
      }
      return true; // Show all if no challenge ID in URL
    })
    .map((s, idx) => {
      // Extract code from files array if available
      const htmlFile = s.files?.find(f => f.filename?.endsWith('.html'));
      const cssFile = s.files?.find(f => f.filename?.endsWith('.css'));
      const jsFile = s.files?.find(f => f.filename?.endsWith('.js'));
      
      const htmlCode = htmlFile?.content || s.htmlCode || s.code || "";
      const cssCode = cssFile?.content || s.cssCode || "";
      const jsCode = jsFile?.content || s.jsCode || "";
      
      console.log(`📊 Normalizing submission #${idx + 1}:`, {
        id: s._id,
        username: s.username,
        challengeId: s.challengeId || s.contest?._id,
        originalHtmlCode: s.htmlCode?.substring(0, 50),
        originalCssCode: s.cssCode?.substring(0, 50),
        originalJsCode: s.jsCode?.substring(0, 50),
        filesArray: s.files,
        normalizedHtmlCode: htmlCode?.substring(0, 50),
        normalizedCssCode: cssCode?.substring(0, 50),
        normalizedJsCode: jsCode?.substring(0, 50)
      });
      
      return {
        _id: s._id || s.id,
        username: s.username || s.user?.name || s.user || "Unknown",
        submittedAt: s.submittedAt || s.createdAt || "— Pending —",
        level: s.level || s.difficulty || "Beginner",
        score: s.score ?? null,
        htmlCode,
        cssCode,
        jsCode,
        challengeTitle: s.contest?.title || s.challengeTitle || "—",
        challengeId: s.challengeId || s.contest?._id || s.contestId,
        anyCode: htmlCode || cssCode || jsCode || "",
        files: s.files || [],
      };
    });

  const filteredSubmissions = normalizedSubmissions.filter((u) => {
    const name = typeof u.username === "string" ? u.username : String(u.username || "");
    const matchesName = name.toLowerCase().includes((search || "").toLowerCase());
    const matchesLevel = levelFilter === "All Levels" || u.level === levelFilter;
    return matchesName && matchesLevel;
  });

  if (loading) return <p>Loading submissions...</p>;

  return (
    <>
      <Header />
      <div className="monitor-container">
        <h2 className="monitor-title">
          🎯 Monitor User Submissions
          {challengeId && (
            <span style={{ fontSize: '1rem', color: '#94a3b8', marginLeft: '10px' }}>
              (Filtered by Challenge)
            </span>
          )}
        </h2>
        <div className="monitor-buttons">
          {challengeId && (
            <button
              className="monitor-button"
              onClick={() => navigate('/monitor')}
              style={{ background: '#3b82f6' }}
            >
              ← Back to All Submissions
            </button>
          )}
          <button
            className="monitor-button"
            onClick={() => {
              // Pass filtered submissions and challengeId to leaderboard
              const leaderboardData = {
                users: filteredSubmissions,
                challengeId: challengeId || null,
                isFiltered: !!challengeId
              };
              // Navigate to host leaderboard (without level in URL)
              navigate('/leaderboard/host', { state: leaderboardData });
            }}
          >
            🏆 View Leaderboard
          </button>
          <button className="monitor-button" onClick={fetchSubmissions}>
            <RefreshCcw size={16} /> Refresh
          </button>
        </div>
        <div className="monitor-stats">
          <div><Users size={16} /> Total Users: {totalUsers}</div>
          <div><Award size={16} /> Completed: {completed}</div>
          <div><Trophy size={16} /> Average Score: {avgScore}</div>
        </div>
        <div className="monitor-filters">
          <input
            type="text"
            placeholder="🔍 Search users..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}>
            <option>All Levels</option>
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
        </div>
        <table className="monitor-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Submitted At</th>
              <th>Level</th>
              <th>Challenge</th>
              <th>Files</th>
              <th>Preview</th>
              <th>Score</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredSubmissions.map((u, index) => (
              <tr key={u._id}>
                <td>{index + 1}</td>
                <td>{u.username}</td>
                <td>{u.submittedAt ?? "— Pending —"}</td>
                <td className={`level-badge ${(u.level || "").toLowerCase()}`}>{u.level}</td>
                <td>{u.challengeTitle || "—"}</td>
                <td>{Array.isArray(u.files) ? u.files.length : 0}</td>
                <td>
                  {u.anyCode
                    ? `${u.anyCode.slice(0, 40)}${u.anyCode.length > 40 ? "…" : ""}`
                    : "—"}
                </td>
                <td>
                  {editingId === u._id ? (
                    <input
                      type="number"
                      value={editScore}
                      onChange={(e) => setEditScore(e.target.value)}
                      onBlur={() => handleSaveScore(u._id)}
                      onKeyDown={(e) => e.key === "Enter" && handleSaveScore(u._id)}
                      autoFocus
                      className="score-input"
                    />
                  ) : u.score !== null ? (
                    u.score
                  ) : (
                    "— Pending —"
                  )}
                </td>
                <td className="monitor-actions">
                  <Pencil size={18} onClick={() => handleStartEditing(u._id, u.score)} />
                  <Eye size={18} onClick={() => handleViewCode(u)} style={{ cursor: 'pointer' }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Code View Modal with Live Preview */}
      {showCodeModal && viewingSubmission && (
        <div className="code-modal-overlay" onClick={handleCloseModal}>
          <div className="code-modal enhanced-modal" onClick={(e) => e.stopPropagation()}>
            <div className="code-modal-header">
              <div className="header-info">
                <h3>Code Submission - {viewingSubmission.username}</h3>
                {(() => {
                  const liveData = getLiveParticipantData(viewingSubmission);
                  return liveData && (
                    <div className="live-indicator">
                      <span className="live-dot"></span>
                      Live Updates
                    </div>
                  );
                })()}
              </div>
              <button className="close-modal-btn" onClick={handleCloseModal}>×</button>
            </div>
            <div className="enhanced-modal-content">
              <div className="submission-info">
                <p><strong>Participant:</strong> {viewingSubmission.username}</p>
                <p><strong>Level:</strong> {viewingSubmission.level}</p>
                <p><strong>Submitted:</strong> {viewingSubmission.submittedAt}</p>
                <p><strong>Score:</strong> {viewingSubmission.score ?? "Not graded"}</p>
                {(() => {
                  const liveData = getLiveParticipantData(viewingSubmission);
                  return liveData && (
                    <p><strong>Last Update:</strong> {new Date(liveData.lastUpdate).toLocaleTimeString()}</p>
                  );
                })()}
              </div>
              <div className="modal-tabs">
                <button 
                  className={`modal-tab ${activeTab === 'html' ? 'active' : ''}`}
                  onClick={() => setActiveTab('html')}
                >
                  HTML
                  {(viewingSubmission.htmlCode || getLiveParticipantData(viewingSubmission)?.htmlCode) && 
                    <span className="code-indicator">●</span>
                  }
                </button>
                <button 
                  className={`modal-tab ${activeTab === 'css' ? 'active' : ''}`}
                  onClick={() => setActiveTab('css')}
                >
                  CSS
                  {(viewingSubmission.cssCode || getLiveParticipantData(viewingSubmission)?.cssCode) && 
                    <span className="code-indicator">●</span>
                  }
                </button>
                <button 
                  className={`modal-tab ${activeTab === 'js' ? 'active' : ''}`}
                  onClick={() => setActiveTab('js')}
                >
                  JavaScript
                  {(viewingSubmission.jsCode || getLiveParticipantData(viewingSubmission)?.jsCode) && 
                    <span className="code-indicator">●</span>
                  }
                </button>
                <button 
                  className={`modal-tab ${activeTab === 'preview' ? 'active' : ''}`}
                  onClick={() => setActiveTab('preview')}
                >
                  Live Preview
                </button>
              </div>
              <div className="tab-content">
                {activeTab === 'html' && (
                  <div className="code-section">
                    <h4>HTML Code</h4>
                    <pre className="code-block">
                      <code>
                        {(() => {
                          const liveData = getLiveParticipantData(viewingSubmission);
                          return liveData?.htmlCode || viewingSubmission.htmlCode || "<!-- No HTML code available -->";
                        })()}
                      </code>
                    </pre>
                  </div>
                )}
                {activeTab === 'css' && (
                  <div className="code-section">
                    <h4>CSS Code</h4>
                    <pre className="code-block">
                      <code>
                        {(() => {
                          const liveData = getLiveParticipantData(viewingSubmission);
                          return liveData?.cssCode || viewingSubmission.cssCode || "/* No CSS code available */";
                        })()}
                      </code>
                    </pre>
                  </div>
                )}
                {activeTab === 'js' && (
                  <div className="code-section">
                    <h4>JavaScript Code</h4>
                    <pre className="code-block">
                      <code>
                        {(() => {
                          const liveData = getLiveParticipantData(viewingSubmission);
                          return liveData?.jsCode || viewingSubmission.jsCode || "// No JavaScript code available";
                        })()}
                      </code>
                    </pre>
                  </div>
                )}
                {activeTab === 'preview' && (
                  <div className="preview-section">
                    <h4>
                      Live Preview
                      <button
                        className="expand-preview-btn"
                        onClick={() => setFullPreview(true)}
                        title="Expand Preview"
                      >
                        ⛶ Expand
                      </button>
                    </h4>
                    <div className="preview-container">
                      <iframe
                        srcDoc={
                          `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
      body {
        margin: 0;
        padding: 20px;
        font-family: system-ui, -apple-system, sans-serif;
      }
      ${getLiveParticipantData(viewingSubmission)?.cssCode || viewingSubmission.cssCode || ""}
    </style>
  </head>
  <body>
    ${getLiveParticipantData(viewingSubmission)?.htmlCode || viewingSubmission.htmlCode || "<p style='color: #666; text-align: center; margin-top: 50px;'>No preview available</p>"}
    <script>
      try {
        ${getLiveParticipantData(viewingSubmission)?.jsCode || viewingSubmission.jsCode || ""}
      } catch(e) {
        console.error('JavaScript Error:', e);
      }
    <\/script>
  </body>
</html>`
                        }
                        className="live-preview-iframe"
                        title="Live Preview"
                        sandbox="allow-scripts"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Preview Overlay */}
      {fullPreview && viewingSubmission && (
        <div className="full-preview-overlay" onClick={() => setFullPreview(false)}>
          <div className="full-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="full-preview-header">
              <h3>Full Preview - {viewingSubmission.username}</h3>
              <button
                className="close-preview-btn"
                onClick={() => setFullPreview(false)}
              >
                ✖ Close
              </button>
            </div>
            <iframe
              srcDoc={
                `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
      body {
        margin: 0;
        padding: 20px;
        font-family: system-ui, -apple-system, sans-serif;
      }
      ${getLiveParticipantData(viewingSubmission)?.cssCode || viewingSubmission.cssCode || ""}
    </style>
  </head>
  <body>
    ${getLiveParticipantData(viewingSubmission)?.htmlCode || viewingSubmission.htmlCode || "<p style='color: #666; text-align: center; margin-top: 50px;'>No preview available</p>"}
    <script>
      try {
        ${getLiveParticipantData(viewingSubmission)?.jsCode || viewingSubmission.jsCode || ""}
      } catch(e) {
        console.error('JavaScript Error:', e);
      }
    <\/script>
  </body>
</html>`
              }
              className="full-preview-iframe"
              title="Full Preview"
              sandbox="allow-scripts"
            />
          </div>
        </div>
      )}
    </>
  );
}
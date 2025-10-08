import { useState, useEffect } from "react";
import { Eye, Pencil, Users, Award, RefreshCcw, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import "../styles/Monitor.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getSubmissions, gradeSubmission } from "../api/leaderboard"; // Leaderbackend API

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

  const navigate = useNavigate();

  // Initialize WebSocket connection
  useEffect(() => {
    const newSocket = io('http://localhost:5000');
    
    newSocket.on('connect', () => {
      console.log('🔌 Monitor connected to WebSocket server');
    });

    newSocket.on('participant-code-update', (data) => {
      console.log('📝 Received code update:', data);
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
      console.log('👁️ Received preview update:', data);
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

  // Fetch submissions from backend
  const fetchSubmissions = async () => {
    try {
      const data = await getSubmissions(); // GET /submissions
      setSubmissions(data);
      setLoading(false);
    } catch (err) {
      console.error("❌ Failed to fetch submissions:", err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmissions();
    const interval = setInterval(fetchSubmissions, 10000); // auto-refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const totalUsers = submissions.length;
  const completed = submissions.filter((u) => u.score !== null).length;
  const avgScore =
    (submissions.reduce((acc, u) => acc + (u.score || 0), 0) / completed || 0).toFixed(1);

  // Start editing a score
  const handleStartEditing = (userId, currentScore) => {
    setEditingId(userId);
    setEditScore(currentScore ?? 0);
  };

  // Save edited score to backend
  const handleSaveScore = async (userId) => {
    try {
      await gradeSubmission(userId, parseInt(editScore, 10)); // POST /submissions/:id/grade
      fetchSubmissions(); // refresh list
    } catch (err) {
      console.error("❌ Failed to grade submission:", err);
      alert("Failed to save score.");
    } finally {
      setEditingId(null);
    }
  };

  // View submission code
  const handleViewCode = (submission) => {
    setViewingSubmission(submission);
    setShowCodeModal(true);
    setActiveTab('html');
  };

  // Get live participant data
  const getLiveParticipantData = (submission) => {
    const userId = submission._id || submission.id;
    return liveParticipants[userId] || null;
  };

  // Close code modal
  const handleCloseModal = () => {
    setShowCodeModal(false);
    setViewingSubmission(null);
  };

  // Normalize incoming submissions to a consistent shape for rendering
  const normalizedSubmissions = submissions.map((s) => ({
    _id: s._id || s.id,
    username: s.username || s.user?.name || s.user || "Unknown",
    submittedAt: s.submittedAt || s.createdAt || "— Pending —",
    level: s.level || s.difficulty || "Beginner",
    score: s.score ?? null,
    htmlCode: s.htmlCode || "",
    cssCode: s.cssCode || "",
    jsCode: s.jsCode || "",
    challengeTitle: s.contest?.title || s.challengeTitle || "—",
  }));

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
        <h2 className="monitor-title">🎯 Monitor User Submissions</h2>

        <div className="monitor-buttons">
          <button
            className="monitor-button"
            onClick={() =>
              navigate(`/leaderboard/${levelFilter}`, { state: { users: submissions } })
            }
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
                  {(u.code || "").slice(0, 40)}{(u.code || "").length > 40 ? "…" : ""}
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

      {/* Enhanced Code View Modal with Live Updates */}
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
                </button>
                <button 
                  className={`modal-tab ${activeTab === 'css' ? 'active' : ''}`}
                  onClick={() => setActiveTab('css')}
                >
                  CSS
                </button>
                <button 
                  className={`modal-tab ${activeTab === 'js' ? 'active' : ''}`}
                  onClick={() => setActiveTab('js')}
                >
                  JavaScript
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
                      <code>{(() => {
                        const liveData = getLiveParticipantData(viewingSubmission);
                        return liveData?.htmlCode || viewingSubmission.htmlCode || "No HTML code available";
                      })()}</code>
                    </pre>
                  </div>
                )}

                {activeTab === 'css' && (
                  <div className="code-section">
                    <h4>CSS Code</h4>
                    <pre className="code-block">
                      <code>{(() => {
                        const liveData = getLiveParticipantData(viewingSubmission);
                        return liveData?.cssCode || viewingSubmission.cssCode || "No CSS code available";
                      })()}</code>
                    </pre>
                  </div>
                )}

                {activeTab === 'js' && (
                  <div className="code-section">
                    <h4>JavaScript Code</h4>
                    <pre className="code-block">
                      <code>{(() => {
                        const liveData = getLiveParticipantData(viewingSubmission);
                        return liveData?.jsCode || viewingSubmission.jsCode || "No JavaScript code available";
                      })()}</code>
                    </pre>
                  </div>
                )}

                {activeTab === 'preview' && (
                  <div className="preview-section">
                    <h4>Live Preview</h4>
                    <div className="preview-container">
                      {(() => {
                        const liveData = getLiveParticipantData(viewingSubmission);
                        const previewHtml = liveData?.previewHtml;
                        
                        if (previewHtml) {
                          return (
                            <iframe
                              srcDoc={previewHtml}
                              className="live-preview-iframe"
                              title="Live Preview"
                            />
                          );
                        } else {
                          return (
                            <div className="no-preview">
                              <p>No live preview available</p>
                              <p>Participant needs to be actively coding to see live updates</p>
                            </div>
                          );
                        }
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </>
  );
}

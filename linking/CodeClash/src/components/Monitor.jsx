import { useState, useEffect } from "react";
import { Eye, Pencil, Users, Award, RefreshCcw, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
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

  const navigate = useNavigate();

  useEffect(() => {
    const newSocket = io('http://localhost:5000');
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
      setSubmissions(data);
      setLoading(false);
    } catch (err) {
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
  };

  const getLiveParticipantData = (submission) => {
    const userId = submission._id || submission.id;
    return liveParticipants[userId] || null;
  };

  const handleCloseModal = () => {
    setShowCodeModal(false);
    setViewingSubmission(null);
  };

  const normalizedSubmissions = submissions.map((s) => ({
    _id: s._id || s.id,
    username: s.username || s.user?.name || s.user || "Unknown",
    submittedAt: s.submittedAt || s.createdAt || "— Pending —",
    level: s.level || s.difficulty || "Beginner",
    score: s.score ?? null,
    htmlCode: s.htmlCode || s.code || "",
    cssCode: s.cssCode || "",
    jsCode: s.jsCode || "",
    challengeTitle: s.contest?.title || s.challengeTitle || "—",
    anyCode: s.htmlCode || s.cssCode || s.jsCode || s.code || s.solution || s.answer || "",
    files: s.files || [],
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
                  Submitted Code 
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
                    <h4>Submitted Code</h4>
                    <pre className="code-block">
                      <code>
                        {(() => {
                          const liveData = getLiveParticipantData(viewingSubmission);
                          return liveData?.htmlCode || viewingSubmission.htmlCode || "No code available";
                        })()}
                      </code>
                    </pre>
                  </div>
                )}
                {activeTab === 'preview' && (
  <div className="preview-section">
    <h4>Live Preview</h4>
    <div className="preview-container">
      <iframe
        srcDoc={
          `
          <html>
            <head>
              <meta charset="UTF-8">
              <style>
                ${getLiveParticipantData(viewingSubmission)?.cssCode || viewingSubmission.cssCode || ""}
              </style>
            </head>
            <body>
              ${getLiveParticipantData(viewingSubmission)?.htmlCode || viewingSubmission.htmlCode || ""}
              <script>
                ${getLiveParticipantData(viewingSubmission)?.jsCode || viewingSubmission.jsCode || ""}
              <\/script>
            </body>
          </html>
          `
        }
        className="live-preview-iframe"
        title="Live Preview"
        style={{ width: "100%", height: "400px", border: "1px solid #333" }}
      />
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
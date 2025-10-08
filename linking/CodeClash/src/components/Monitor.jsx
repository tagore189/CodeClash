import { useState, useEffect } from "react";
import { Eye, Pencil, Users, Award, RefreshCcw, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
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

  const navigate = useNavigate();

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

      {/* Code View Modal */}
      {showCodeModal && viewingSubmission && (
        <div className="code-modal-overlay" onClick={handleCloseModal}>
          <div className="code-modal" onClick={(e) => e.stopPropagation()}>
            <div className="code-modal-header">
              <h3>Code Submission - {viewingSubmission.username}</h3>
              <button className="close-modal-btn" onClick={handleCloseModal}>×</button>
            </div>
            
            <div className="code-modal-content">
              <div className="submission-info">
                <p><strong>Participant:</strong> {viewingSubmission.username}</p>
                <p><strong>Level:</strong> {viewingSubmission.level}</p>
                <p><strong>Submitted:</strong> {viewingSubmission.submittedAt}</p>
                <p><strong>Score:</strong> {viewingSubmission.score ?? "Not graded"}</p>
              </div>

              <div className="code-tabs">
                <div className="code-tab active">HTML</div>
                <div className="code-tab">CSS</div>
                <div className="code-tab">JavaScript</div>
              </div>

              <div className="code-viewer">
                <div className="code-section">
                  <h4>HTML Code</h4>
                  <pre className="code-block">
                    <code>{viewingSubmission.htmlCode || "No HTML code available"}</code>
                  </pre>
                </div>

                <div className="code-section">
                  <h4>CSS Code</h4>
                  <pre className="code-block">
                    <code>{viewingSubmission.cssCode || "No CSS code available"}</code>
                  </pre>
                </div>

                <div className="code-section">
                  <h4>JavaScript Code</h4>
                  <pre className="code-block">
                    <code>{viewingSubmission.jsCode || "No JavaScript code available"}</code>
                  </pre>
                </div>
              </div>

              <div className="code-preview">
                <h4>Live Preview</h4>
                <iframe
                  title="Code Preview"
                  sandbox="allow-scripts"
                  srcDoc={`
                    <!DOCTYPE html>
                    <html>
                    <head>
                      <style>${viewingSubmission.cssCode || ""}</style>
                    </head>
                    <body>
                      ${viewingSubmission.htmlCode || ""}
                      <script>${viewingSubmission.jsCode || ""}</script>
                    </body>
                    </html>
                  `}
                  className="preview-iframe"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </>
  );
}

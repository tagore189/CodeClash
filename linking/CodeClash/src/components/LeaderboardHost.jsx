import { useNavigate, useEffect, useState } from "react";
import "../styles/LeaderboardHost.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getSubmissions, gradeSubmission } from "../api/leaderboard"; // fixed API imports

export default function LeaderboardHost() {
  const navigate = useNavigate();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewingSubmission, setViewingSubmission] = useState(null);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [activeTab, setActiveTab] = useState('html');

  const levels = ["Beginner", "Intermediate", "Advanced"];

  // Fetch all submissions
  const fetchSubmissions = async () => {
    try {
      const data = await getSubmissions(); // GET /submissions
      setSubmissions(data);
    } catch (err) {
      console.error("❌ Failed to fetch submissions:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmissions();
    const interval = setInterval(fetchSubmissions, 10000); // refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const handleGrade = async (submissionId) => {
    const gradeInput = prompt("Enter score for this submission (0-100):");
    if (gradeInput === null) return;

    const grade = parseInt(gradeInput, 10);
    if (isNaN(grade) || grade < 0 || grade > 100) {
      alert("❌ Invalid score!");
      return;
    }

    try {
      await gradeSubmission(submissionId, grade); // POST /submissions/:id/grade
      await fetchSubmissions(); // refresh after grading
      alert("✅ Submission graded successfully!");
    } catch (err) {
      console.error("❌ Grading failed:", err);
      alert("Failed to grade submission.");
    }
  };

  // Handle viewing code
  const handleViewCode = (submission) => {
    setViewingSubmission(submission);
    setShowCodeModal(true);
    setActiveTab('html');
  };

  // Close code modal
  const handleCloseModal = () => {
    setShowCodeModal(false);
    setViewingSubmission(null);
  };

  const getSortedUsers = (level) =>
    submissions
      .filter((u) => u.level === level)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  if (loading) return <p>Loading submissions...</p>;

  return (
    <>
      <Header />
      <div className="leaderboard-container">
        <h2 className="leaderboard-title">🏅 Overall Leaderboard</h2>

        {levels.map((lvl) => {
          const sortedUsers = getSortedUsers(lvl);
          return (
            <div key={lvl} className="leaderboard-section">
              <h3 className="leaderboard-subtitle">{lvl}</h3>
              {sortedUsers.length > 0 ? (
                <div className="leaderboard-list">
                  {sortedUsers.map((user, index) => (
                    <div key={user._id} className="leader-card">
                      <div className="leader-left">
                        <span className="leader-rank">#{index + 1}</span>
                        <span className="leader-name">{user.username}</span>
                      </div>
                      <div className="leader-right">
                        <span className="leader-points">
                          {user.score !== null ? `${user.score} pts` : "Pending"}
                        </span>
                        <div className="action-buttons">
                          <button
                            className="view-code-btn"
                            onClick={() => handleViewCode(user)}
                            title="View submitted code"
                          >
                            👁️ View Code
                          </button>
                          {user.score === null && (
                            <button
                              className="grade-btn"
                              onClick={() => handleGrade(user._id)}
                            >
                              Grade
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="no-data-text">No submissions in {lvl}.</p>
              )}
            </div>
          );
        })}

        <button className="back-btn" onClick={() => navigate("/monitor")}>
          ⬅️ Back to Monitor
        </button>
      </div>

      {/* Code Review Modal */}
      {showCodeModal && viewingSubmission && (
        <div className="code-modal-overlay" onClick={handleCloseModal}>
          <div className="code-modal" onClick={(e) => e.stopPropagation()}>
            <div className="code-modal-header">
              <h3>Code Review - {viewingSubmission.username}</h3>
              <button className="close-modal-btn" onClick={handleCloseModal}>×</button>
            </div>
            
            <div className="modal-content">
              <div className="submission-info">
                <p><strong>Participant:</strong> {viewingSubmission.username}</p>
                <p><strong>Level:</strong> {viewingSubmission.level}</p>
                <p><strong>Submitted:</strong> {viewingSubmission.submittedAt}</p>
                <p><strong>Score:</strong> {viewingSubmission.score ?? "Not graded"}</p>
                <p><strong>Challenge:</strong> {viewingSubmission.challengeTitle}</p>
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
                  Preview
                </button>
              </div>

              <div className="tab-content">
                {activeTab === 'html' && (
                  <div className="code-section">
                    <h4>HTML Code</h4>
                    <pre className="code-block">
                      <code>{viewingSubmission.files?.find(f => f.filename === 'index.html')?.content || "No HTML code available"}</code>
                    </pre>
                  </div>
                )}

                {activeTab === 'css' && (
                  <div className="code-section">
                    <h4>CSS Code</h4>
                    <pre className="code-block">
                      <code>{viewingSubmission.files?.find(f => f.filename === 'styles.css')?.content || "No CSS code available"}</code>
                    </pre>
                  </div>
                )}

                {activeTab === 'js' && (
                  <div className="code-section">
                    <h4>JavaScript Code</h4>
                    <pre className="code-block">
                      <code>{viewingSubmission.files?.find(f => f.filename === 'script.js')?.content || "No JavaScript code available"}</code>
                    </pre>
                  </div>
                )}

                {activeTab === 'preview' && (
                  <div className="preview-section">
                    <h4>Code Preview</h4>
                    <div className="preview-container">
                      <pre className="code-preview">
                        <code>{viewingSubmission.code || "No code available for preview"}</code>
                      </pre>
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-actions">
                {viewingSubmission.score === null && (
                  <button
                    className="grade-from-modal-btn"
                    onClick={() => {
                      handleCloseModal();
                      handleGrade(viewingSubmission._id);
                    }}
                  >
                    Grade This Submission
                  </button>
                )}
                <button className="close-modal-btn-secondary" onClick={handleCloseModal}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </>
  );
}

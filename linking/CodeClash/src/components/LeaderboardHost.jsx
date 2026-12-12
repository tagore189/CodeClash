import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../styles/LeaderboardHost.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getSubmissions, gradeSubmission } from "../api/leaderboard"; // fixed API imports

export default function LeaderboardHost() {
  const navigate = useNavigate();
  const location = useLocation();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewingSubmission, setViewingSubmission] = useState(null);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [activeTab, setActiveTab] = useState('html');
  const [accessError, setAccessError] = useState("");

  // Get filtered data from navigation state
  const passedUsers = useMemo(() => location.state?.users || [], [location.state?.users]);
  const challengeId = location.state?.challengeId || null;
  const isFiltered = location.state?.isFiltered || false;

  const levels = ["Beginner", "Intermediate", "Advanced"];

  // Fetch all submissions
  const fetchSubmissions = useCallback(async () => {
    try {
      console.log("📥 Fetching submissions...", { passedUsersLength: passedUsers.length, challengeId });
      
      // If we have passed users from Monitor (filtered), use them
      if (passedUsers.length > 0) {
        console.log("✅ Using passed users:", passedUsers.length);
        setSubmissions(passedUsers);
        setLoading(false);
        return;
      }
      
      // Otherwise fetch all submissions
      console.log("🌐 Fetching from API...");
      const data = await getSubmissions(); // GET /submissions
      console.log("📊 Received data:", data.length);
      
      // If challengeId is provided, filter by it
      if (challengeId) {
        const filtered = data.filter(s => {
          const submissionChallengeId = s.challengeId || s.contest?._id || s.contestId;
          return submissionChallengeId === challengeId;
        });
        console.log("🔍 Filtered by challengeId:", filtered.length);
        setSubmissions(filtered);
      } else {
        console.log("📋 Using all submissions:", data.length);
        setSubmissions(data);
      }
    } catch (err) {
      if (err.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      setAccessError(err.status === 403
        ? "Host access is required to view submissions."
        : "Unable to load submissions.");
      setSubmissions([]); // Set empty array on error
    } finally {
      console.log("✅ Setting loading to false");
      setLoading(false);
    }
  }, [challengeId, navigate, passedUsers]);

  useEffect(() => {
    fetchSubmissions();
    const interval = setInterval(fetchSubmissions, 10000); // refresh every 10s
    return () => clearInterval(interval);
  }, [fetchSubmissions]);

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
      if (err.status === 401) {
        navigate("/login", { replace: true });
      } else if (err.status === 403) {
        setAccessError("Host access is required to grade submissions.");
      } else {
        alert("Failed to grade submission.");
      }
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

  if (loading) {
    return (
      <>
        <Header />
        <div className="leaderboard-container">
          <p style={{ color: 'white', fontSize: '1.5rem', textAlign: 'center', marginTop: '100px' }}>
            Loading submissions...
          </p>
        </div>
        <Footer />
      </>
    );
  }
  if (accessError) {
    return (
      <>
        <Header />
        <div className="leaderboard-container" role="alert">{accessError}</div>
        <Footer />
      </>
    );
  }

  console.log("📊 Leaderboard Data:", {
    submissions: submissions.length,
    passedUsers: passedUsers.length,
    challengeId,
    isFiltered
  });

  return (
    <>
      <Header />
      <div className="leaderboard-container">
        <h2 className="leaderboard-title">
          🏅 Overall Leaderboard
          <br></br>
          {isFiltered && (
            <span style={{ fontSize: '1.2rem', color: '#94a3b8' }}>
              Filtered by Challenge
            </span>
          )}
        </h2>
        {isFiltered && (
          <button
            onClick={() => navigate('/monitor')}
            style={{
              background: '#3b82f6',
              color: 'white',
              border: 'none',
              padding: '10px 20px',
              borderRadius: '8px',
              cursor: 'pointer',
              marginBottom: '20px',
              fontSize: '14px',
              fontWeight: '600'
            }}
          >
            ← Back to Monitor
          </button>
        )}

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

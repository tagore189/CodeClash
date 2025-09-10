import { useNavigate, useEffect, useState } from "react";
import "../styles/LeaderboardHost.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getSubmissions, gradeSubmission } from "../api/leaderboard"; // fixed API imports

export default function LeaderboardHost() {
  const navigate = useNavigate();
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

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
      <Footer />
    </>
  );
}

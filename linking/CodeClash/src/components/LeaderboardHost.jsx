import { useNavigate, useLocation } from "react-router-dom";
import "../styles/LeaderboardHost.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";

export default function LeaderboardHost() {
  const navigate = useNavigate();
  const location = useLocation();

  const users = location.state?.users || [];

  const levels = ["Beginner", "Intermediate", "Advanced"];

  const getSortedUsers = (level) =>
    users
      .filter((u) => u.level === level && u.score !== null)
      .sort((a, b) => b.score - a.score);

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
                    <div key={user.id} className="leader-card">
                      <div className="leader-left">
                        <span className="leader-rank">#{index + 1}</span>
                        <span className="leader-name">{user.name}</span>
                      </div>
                      <div className="leader-right">
                        <span className="leader-points">{user.score} pts</span>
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

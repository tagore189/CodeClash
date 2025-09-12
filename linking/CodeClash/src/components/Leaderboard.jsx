import React, { useEffect, useState } from "react";
import "../styles/Leaderboard.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getLeaderboard } from "../api/leaderboard";

// Podium Component
function Podium({ topThree }) {
  return (
    <div className="podium">
      <div className="podium-box silver">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[1]?.username || "Player2"}
          <br />
          {topThree[1]?.score ?? 0}⭐
        </div>
        <div className="position">2</div>
      </div>
      <div className="podium-box gold">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[0]?.username || "Player1"}
          <br />
          {topThree[0]?.score ?? 0}⭐
        </div>
        <div className="trophy">🏆</div>
        <div className="position">1</div>
      </div>
      <div className="podium-box bronze">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[2]?.username || "Player3"}
          <br />
          {topThree[2]?.score ?? 0}⭐
        </div>
        <div className="position">3</div>
      </div>
    </div>
  );
}

// Leader List Component
function LeaderList({ users }) {
  return (
    <div className="list">
      {users.map((user, idx) => (
        <div className="list-item" key={idx}>
          <span className="rank">{idx + 4}.</span>
          <span className="avatar">👤</span>
          <span className="username">{user.username}</span>
          <span className="points">{user.score}pts⭐</span>
        </div>
      ))}
    </div>
  );
}

// Main Leaderboard Component
export default function Leaderboard() {
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchLeaderboard = async () => {
    try {
      const data = await getLeaderboard();
      const graded = data.filter((entry) => entry.status === "graded");
      graded.sort((a, b) =>
        b.score === a.score ? new Date(a.submittedAt) - new Date(b.submittedAt) : b.score - a.score
      );
      setLeaderboard(graded);
      setLoading(false);
    } catch (err) {
      console.error("Error fetching leaderboard:", err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaderboard();
    const interval = setInterval(fetchLeaderboard, 10000);
    return () => clearInterval(interval);
  }, []);

  // Fallback fake leaderboard if nothing is available
  const fakeLeaderboard = [
    { username: "Alice", score: 120 },
    { username: "Bob", score: 100 },
    { username: "Charlie", score: 80 },
    { username: "David", score: 70 },
    { username: "Eve", score: 60 },
  ];

  const displayLeaderboard = leaderboard.length > 0 ? leaderboard : fakeLeaderboard;
  const topThree = displayLeaderboard.slice(0, 3);
  const others = displayLeaderboard.slice(3);

  return (
    <div className="leaderboard-app">
      <Header />
      <main className="leaderboard-main">
        <h2 className="prompt-title">LEADERBOARD THIS WEEK!</h2>
        {loading && leaderboard.length === 0 ? (
          <p>Loading leaderboard...</p>
        ) : leaderboard.length === 0 ? (
          <p className="haha">Showing previous leaderboard:</p>
        ) : null}
        <Podium topThree={topThree} />
        <LeaderList users={others} />
      </main>
      <Footer />
    </div>
  );
}

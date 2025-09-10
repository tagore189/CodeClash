import React, { useEffect, useState } from "react";
import "../styles/Leaderboard.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getLeaderboard } from "../api/leaderboard"; // Ensure this hits Leaderbackend API

// Podium Component
function Podium({ topThree }) {
  return (
    <div className="podium">
      <div className="podium-box silver">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[1]?.username}
          <br />
          {topThree[1]?.score}⭐
        </div>
        <div className="position">2</div>
      </div>
      <div className="podium-box gold">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[0]?.username}
          <br />
          {topThree[0]?.score}⭐
        </div>
        <div className="trophy">🏆</div>
        <div className="position">1</div>
      </div>
      <div className="podium-box bronze">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[2]?.username}
          <br />
          {topThree[2]?.score}⭐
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

  const fetchLeaderboard = async () => {
    try {
      const data = await getLeaderboard(); // GET /leaderboard from Leaderbackend
      // Filter only graded submissions
      const graded = data.filter((entry) => entry.status === "graded");
      // Sort by score descending, then time ascending
      graded.sort((a, b) =>
        b.score === a.score ? new Date(a.submittedAt) - new Date(b.submittedAt) : b.score - a.score
      );
      setLeaderboard(graded);
    } catch (err) {
      console.error("Error fetching leaderboard:", err);
    }
  };

  useEffect(() => {
    fetchLeaderboard();
    const interval = setInterval(fetchLeaderboard, 10000); // refresh every 10s
    return () => clearInterval(interval);
  }, []);

  if (leaderboard.length === 0) {
    return (
      <div className="leaderboard-app">
        <Header />
        <main className="leaderboard-main">
          <h2 className="prompt-title">LEADERBOARD THIS WEEK!</h2>
          <p>Loading leaderboard...</p>
        </main>
        <Footer />
      </div>
    );
  }

  const topThree = leaderboard.slice(0, 3);
  const others = leaderboard.slice(3);

  return (
    <div className="leaderboard-app">
      <Header />
      <main className="leaderboard-main">
        <h2 className="prompt-title">LEADERBOARD THIS WEEK!</h2>
        <Podium topThree={topThree} />
        <LeaderList users={others} />
      </main>
      <Footer />
    </div>
  );
}

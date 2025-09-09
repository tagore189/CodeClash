import React, { useEffect, useState } from "react";
import "../styles/Leaderboard.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";

// Sample leaderboard data
const leaderboard = [
  { name: "user09213", points: 1024 },
  { name: "user09214", points: 965 },
  { name: "user09216", points: 865 },
  { name: "user0675", points: 749 },
  { name: "user2675", points: 699 }
.,];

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


  // Function to fetch leaderboard
  const fetchLeaderboard = () => {
    getLeaderboard()
      .then((data) => setLeaders(data))
      .catch((err) => console.error("Error fetching leaderboard:", err));
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await fetchLeaderboard();
        setLeaderboard(data);
      } catch (err) {
        console.error("Failed to load leaderboard:", err);
      }
    };
    loadData();
    const interval = setInterval(loadData, 10000); // refresh every 10s
    return () => clearInterval(interval);
      }, []);

  if (leaders.length === 0) {
    return (
      <div className="leaderboard-app">
        <Header />
        <main className="leaderboard-main">
          <h2 className="prompt-title">LEADER BOARD THIS WEEK!</h2>
          <p>Loading leaderboard...</p>
        </main>
        <Footer />
      </div>
    );
  }

  const topThree = leaders.slice(0, 3);
  const others = leaders.slice(3);

  return (
    <div className="leaderboard-app">
      <Header />

      <main className="leaderboard-main">
        <h2 className="prompt-title">LEADER BOARD THIS WEEK!</h2>
        <Podium topThree={topThree} />
        <LeaderList users={others} />
      </main>

      <Footer />
    </div>
  );
}

import React from "react";
import "../styles/Leaderboard.css";
import profileIcon from "../assets/i.png"; // Ensure this path is correct
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";

// 🔸 Leaderboard Data
const leaderboard = [
  { name: "user09213", points: 1024 },
  { name: "user09214", points: 965 },
  { name: "user09216", points: 865 },
  { name: "user0675", points: 749 },
  { name: "user2675", points: 699 },
];

// 🔸 Podium Component
function Podium({ topThree }) {
  return (
    <div className="podium">
      <div className="podium-box silver">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[1].name}
          <br />
          {topThree[1].points}⭐
        </div>
        <div className="position">2</div>
      </div>
      <div className="podium-box gold">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[0].name}
          <br />
          {topThree[0].points}⭐
        </div>
        <div className="trophy">🏆</div>
        <div className="position">1</div>
      </div>
      <div className="podium-box bronze">
        <div className="avatar">👤</div>
        <div className="score">
          {topThree[2].name}
          <br />
          {topThree[2].points}⭐
        </div>
        <div className="position">3</div>
      </div>
    </div>
  );
}

// 🔸 Leader List Component
function LeaderList({ users }) {
  return (
    <div className="list">
      {users.map((user, idx) => (
        <div className="list-item" key={idx}>
          <span className="rank">{idx + 4}.</span>
          <span className="avatar">👤</span>
          <span className="username">{user.name}</span>
          <span className="points">{user.points}pts⭐</span>
        </div>
      ))}
    </div>
  );
}

// 🔸 Main Leaderboard Component
export default function Leaderboard() {
  const topThree = leaderboard.slice(0, 3);
  const others = leaderboard.slice(3);

  return (
    <div className="codeclash-container">
      <Header />
      <h2 className="prompt-title">LEADER BOARD THIS WEEK!</h2>
      <Podium topThree={topThree} />
      <LeaderList users={others} />
      <Footer />
    </div>
  );
}

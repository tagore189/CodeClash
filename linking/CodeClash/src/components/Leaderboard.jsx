import React, { useCallback, useEffect, useState } from "react";
import "../styles/Leaderboard.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getLeaderboard } from "../api/leaderboard";
import { getChallenges } from "../api/challenges";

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
  const [contests, setContests] = useState([]);
  const [selectedContest, setSelectedContest] = useState("");

  const fetchLeaderboard = useCallback(async () => {
    try {
      const data = await getLeaderboard();
      let graded = data.filter((entry) => entry.status === "graded");
      
      // Filter by selected contest if one is selected
      if (selectedContest) {
        graded = graded.filter((entry) => 
          String(entry.challengeId || entry.contestId) === String(selectedContest)
        );
      }
      
      graded.sort((a, b) =>
        b.score === a.score ? new Date(a.submittedAt) - new Date(b.submittedAt) : b.score - a.score
      );
      setLeaderboard(graded);
      setLoading(false);
    } catch (err) {
      console.error("Error fetching leaderboard:", err);
      setLoading(false);
    }
  }, [selectedContest]);

  const fetchContests = useCallback(async () => {
    try {
      const data = await getChallenges();
      setContests(data || []);
      // Auto-select first contest if available
      if (data && data.length > 0) {
        setSelectedContest((current) => current || data[0]._id || data[0].id);
      }
    } catch (err) {
      console.error("Error fetching contests:", err);
    }
  }, []);

  useEffect(() => {
    fetchContests();
  }, [fetchContests]);

  useEffect(() => {
    if (selectedContest) {
      fetchLeaderboard();
      const interval = setInterval(fetchLeaderboard, 10000);
      return () => clearInterval(interval);
    }
  }, [selectedContest, fetchLeaderboard]);

  // Fallback fake leaderboard only if no contest is selected
  const fakeLeaderboard = [
    { username: "Alice", score: 120 },
    { username: "Bob", score: 100 },
    { username: "Charlie", score: 80 },
    { username: "David", score: 70 },
    { username: "Eve", score: 60 },
  ];

  // Only show fake leaderboard if no contest is selected and no real data
  const displayLeaderboard = leaderboard.length > 0 
    ? leaderboard 
    : (!selectedContest ? fakeLeaderboard : []);
  const topThree = displayLeaderboard.slice(0, 3);
  const others = displayLeaderboard.slice(3);

  // Get selected contest name
  const selectedContestName = selectedContest 
    ? contests.find(c => (c._id || c.id) === selectedContest)?.title || "Contest"
    : "All Contests";

  return (
    <div className="leaderboard-app">
      <Header />
      <main className="leaderboard-main">
        <h2 className="prompt-title">
          LEADERBOARD {selectedContest && `- ${selectedContestName}`}
        </h2>
        
        {/* Contest Selector */}
        <div className="contest-selector" style={{
          margin: '20px auto',
          maxWidth: '600px',
          textAlign: 'center'
        }}>
          <label htmlFor="contest-select" style={{
            fontSize: '1.1rem',
            color: '#8dd4e1',
            marginRight: '15px',
            fontWeight: '600'
          }}>
            Select Contest:
          </label>
          <select
            id="contest-select"
            value={selectedContest}
            onChange={(e) => setSelectedContest(e.target.value)}
            style={{
              padding: '10px 20px',
              fontSize: '1rem',
              borderRadius: '8px',
              border: '2px solid #8dd4e1',
              backgroundColor: '#0A1E26',
              color: '#fff',
              cursor: 'pointer',
              minWidth: '250px',
              fontWeight: '500'
            }}
          >
            <option value="">-- All Contests --</option>
            {contests.map((contest) => (
              <option key={contest._id || contest.id} value={contest._id || contest.id}>
                {contest.title || contest.name || 'Untitled Contest'}
              </option>
            ))}
          </select>
        </div>
        {loading && leaderboard.length === 0 ? (
          <p>Loading leaderboard...</p>
        ) : leaderboard.length === 0 && selectedContest ? (
          <p className="haha">No submissions yet for this contest. Be the first to compete!</p>
        ) : leaderboard.length === 0 ? (
          <p className="haha">No leaderboard data available yet.</p>
        ) : null}
        <Podium topThree={topThree} />
        <LeaderList users={others} />
      </main>
      <Footer />
    </div>
  );
}

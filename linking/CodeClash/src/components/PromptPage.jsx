// src/pages/PromptPage.jsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/PromptPage.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getChallenges } from "../api/challenges"; // ✅ fixed wrapper

export default function PromptPage() {
  const navigate = useNavigate();
  const [challenges, setChallenges] = useState([]);
  const [selectedLevel, setSelectedLevel] = useState("");

  // Fetch challenges from participant backend
  const fetchChallenges = async () => {
    try {
      const data = await getChallenges(); // ✅ returns array of challenges
      setChallenges(data);
    } catch (err) {
      console.error("❌ Error fetching challenges:", err);
    }
  };

  useEffect(() => {
    fetchChallenges();

    // Auto-refresh every 5 seconds
    const interval = setInterval(fetchChallenges, 5000);
    return () => clearInterval(interval);
  }, []);

  // Format countdown timer
  const getTimeRemaining = (endTime) => {
    if (!endTime) return "No deadline";
    const total = new Date(endTime).getTime() - Date.now();
    if (total <= 0) return "0d 0h 0m 0s";
    const seconds = Math.floor((total / 1000) % 60);
    const minutes = Math.floor((total / 1000 / 60) % 60);
    const hours = Math.floor((total / (1000 * 60 * 60)) % 24);
    const days = Math.floor(total / (1000 * 60 * 60 * 24));
    return `${days}d ${hours}h ${minutes}m ${seconds}s`;
  };

  const handleLevelClick = (level) => setSelectedLevel(level);

  const handleJoinClick = (challengeId) => {
    navigate(`/compiler/${challengeId}`, { state: { level: selectedLevel } });
    setSelectedLevel("");
  };

  return (
    <div className="prompt-page">
      <div className="page-wrapper">
        <Header />
        <div className="container">
          <h2 className="live-heading">Live Challenges</h2>

          {challenges.length === 0 ? (
            <p>No challenges available right now.</p>
          ) : (
            challenges.map((challenge) => (
              <div key={challenge._id} className="card">
                <div className="card-header">
                  <h3>
                    <strong>{challenge.title}</strong>
                  </h3>
                  <span className="timer">{getTimeRemaining(challenge.end)}</span>
                </div>
                <div className="card-content">
                  <p>
                    <strong>Description:</strong> {challenge.description}
                  </p>

                  <div className="level-section">
                    <div className="level-left">
                      <span>
                        <strong>Select your level</strong>
                      </span>
                      <div className="level-buttons">
                        {["Beginner", "Intermediate", "Advanced"].map((level) => (
                          <button
                            key={level}
                            className={`level-btn ${selectedLevel === level ? "selected" : ""}`}
                            onClick={() => handleLevelClick(level)}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="level-right">
                      <button
                        className="start-btn"
                        onClick={() => handleJoinClick(challenge._id)}
                        disabled={!selectedLevel}
                      >
                        Join Now →
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
        <Footer />
      </div>
    </div>
  );
}

// src/pages/PromptPage.jsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/PromptPage.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import { getChallenges } from "../api/challenges";

export default function PromptPage() {
  const navigate = useNavigate();
  const [challenges, setChallenges] = useState([]);
  const [selectedLevel, setSelectedLevel] = useState("");

  // Fetch challenges
  const fetchChallenges = async () => {
    try {
      const data = await getChallenges(); // returns array of challenges
      setChallenges(data);
    } catch (err) {
      console.error("❌ Error fetching challenges:", err);
    }
  };

  useEffect(() => {
    fetchChallenges();
    // Refresh every 5s
    const interval = setInterval(fetchChallenges, 5000);
    return () => clearInterval(interval);
  }, []);

  // Countdown formatter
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

  // Check if competition has ended
  const isCompetitionEnded = (endTime) => {
    if (!endTime) return false;
    return new Date(endTime).getTime() <= Date.now();
  };

  const handleLevelClick = (level, challengeId) => {
    setSelectedLevel(level);
    // Store level selection per challenge
    localStorage.setItem(`level_${challengeId}`, level);
  };

  const handleJoinClick = (challengeId, endTime) => {
    if (isCompetitionEnded(endTime)) {
      alert("❌ This competition has ended. You cannot join it anymore.");
      return;
    }
    navigate(`/compiler/${challengeId}`, { state: { level: selectedLevel } });
    // Don't clear selectedLevel here - let each challenge maintain its own state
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
                  <span className={`timer ${isCompetitionEnded(challenge.end) ? 'ended' : ''}`}>
                    {isCompetitionEnded(challenge.end) ? 'ENDED' : getTimeRemaining(challenge.end)}
                  </span>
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
                        {["Beginner", "Intermediate", "Advanced"].map((level) => {
                          const storedLevel = localStorage.getItem(`level_${challenge._id}`);
                          const isSelected = selectedLevel === level || storedLevel === level;
                          return (
                            <button
                              key={level}
                              className={`level-btn ${isSelected ? "selected" : ""}`}
                              onClick={() => handleLevelClick(level, challenge._id)}
                            >
                              {level}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="level-right">
                      <button
                        className={`start-btn ${isCompetitionEnded(challenge.end) ? 'disabled' : ''}`}
                        onClick={() => handleJoinClick(challenge._id, challenge.end)}
                        disabled={isCompetitionEnded(challenge.end) || (!selectedLevel && !localStorage.getItem(`level_${challenge._id}`))}
                      >
                        {isCompetitionEnded(challenge.end) ? 'Competition Ended' : 'Join Now →'}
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

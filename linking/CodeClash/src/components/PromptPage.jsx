import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/PromptPage.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";

export default function PromptPage() {
  const navigate = useNavigate();

  const deadlineMain = Date.now() + 28 * 60 * 60 * 1000 + 24 * 60 * 1000 + 45 * 1000;
  const deadlineOther = Date.now() + 48 * 60 * 60 * 1000 + 20 * 60 * 1000 + 15 * 1000;

  const [timeLeftMain, setTimeLeftMain] = useState(getTimeRemaining(deadlineMain));
  const [timeLeftOther, setTimeLeftOther] = useState(getTimeRemaining(deadlineOther));
  const [selectedLevel, setSelectedLevel] = useState(""); // <-- NEW STATE

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeftMain(getTimeRemaining(deadlineMain));
      setTimeLeftOther(getTimeRemaining(deadlineOther));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  function getTimeRemaining(endTime) {
    const total = endTime - Date.now();
    if (total <= 0) return "0d 0h 0m 0s";
    const seconds = Math.floor((total / 1000) % 60);
    const minutes = Math.floor((total / 1000 / 60) % 60);
    const hours = Math.floor((total / (1000 * 60 * 60)) % 24);
    const days = Math.floor(total / (1000 * 60 * 60 * 24));
    return `${days}d ${hours}h ${minutes}m ${seconds}s`;
  }

  function handleLevelClick(level) {
    setSelectedLevel(level);
  }

  function handleJoinClick() {
    navigate("/compiler");
    setSelectedLevel(""); // clear selected level if you want
  }

  return (
    <div className="prompt-page">
      <div className="page-wrapper">
        <Header />
        <div className="container">
          <h2 className="live-heading">Live Now:</h2>

          <div className="card">
            <div className="card-header">
              <h3><strong>CORE CHALLENGE</strong></h3>
              <span className="timer">{timeLeftMain}</span>
            </div>
            <div className="card-content">
              <p><strong>Prompt:</strong> <em>To build a Book Memory Vault</em></p>
              <p><strong>Description:</strong> Track books you've read and organize them with personalized tags based on mood, genre, or emotional impact.</p>

              <div className="level-section">
                <div className="level-left">
                  <span><strong>Select your level</strong></span>
                  <div className="level-buttons">
                    {["Beginner", "Intermediate", "Advanced"].map(level => (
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
                  <button className="start-btn" onClick={handleJoinClick}>
                    Join Now →
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3>OTHER CHALLENGES</h3>
              <span className="timer">{timeLeftOther}</span>
            </div>
            <div className="card-content">
              <p><strong>@TechSolutions has hosted:</strong></p>
              <p><em>Prompt: Build a Color Palette Picker</em></p>
              <div className="level-right">
                <button className="start-btn" onClick={handleJoinClick}>Join Now →</button>
              </div>
            </div>
          </div>
        </div>
        <Footer />
      </div>
    </div>
  );
}

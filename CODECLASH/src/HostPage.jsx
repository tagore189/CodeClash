import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./CodeClash.css";

export default function HostPage() {
  const navigate = useNavigate();
  const [levelSelected, setLevelSelected] = useState(null);

  return (
    <div className="codeclash-container">
      <header className="header">
        <div className="logo-section">
          <img src="logo.jpg" alt="CodeClash Logo" className="logo-img" />
          <h1>CODECLASH</h1>
        </div>

        <div className="icons">
          <i className="bell">🔔</i>
          <i className="user" onClick={() => navigate("/profile")}>👤</i>
          <i className="menu">☰</i>
        </div>
      </header>

      <main>
        <h2 className="prompt-title">Today's Prompt / Theme -</h2>
        <p className="prompt">🗒️ <em>One-Line-A-Day Journal</em></p>
        <p className="description">A minimalist journal that <span className="highlight">only allows one sentence per day.</span></p>
        <h3>Choose your competition level</h3>
        <div className="level-buttons">
          <button className="level-btn" onClick={() => setLevelSelected("BEGINNER")}>BEGINNER</button>
          <button className="level-btn" onClick={() => setLevelSelected("INTERMEDIATE")}>INTERMEDIATE</button>
          <button className="level-btn" onClick={() => setLevelSelected("ADVANCED")}>ADVANCED</button>
          <button className="host-btn" onClick={() => {
            if (levelSelected) {
              navigate("/compile");
            } else {
              alert("Please select a level first.");
            }
          }}>
            HOST YOUR COMPETITION
          </button>
        </div>
      </main>
     <footer className="footer">
      <span className="footer-link" onClick={() => navigate("/contact")}>Contact Us</span>
      <span className="footer-link" onClick={() => navigate("/about")}>About Us</span>
      <span className="footer-link" onClick={() => navigate("/terms")}>Terms and Conditions</span>
      <span>@codeclash_coding</span>
    </footer>
    </div>
  );
}
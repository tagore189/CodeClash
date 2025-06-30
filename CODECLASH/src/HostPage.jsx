import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./CodeClash.css";

export default function HostPage() {
  const navigate = useNavigate();
  const [levelSelected, setLevelSelected] = useState(null);

  return (
    <div className="codeclash-container">
      <header className="header">
        <img src="logo.png" alt="CodeClash Logo" className="logo" />
        <h1>CODECLASH</h1>
        <div className="icons">
          <i className="bell">🔔</i>
          <i className="user" onClick={() => navigate("/profile")}>👤</i>
          <i className="menu">☰</i>
        </div>
      </header>
      <hr />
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
      <footer>
        <p>
          <span className="footer-link" onClick={() => navigate("/contact")}>
            Contact Us
          </span> | About us | Terms and conditions | @website name
        </p>
      </footer>
    </div>
  );
}
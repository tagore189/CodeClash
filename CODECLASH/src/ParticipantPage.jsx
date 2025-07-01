// src/ParticipantPage.jsx
import React from "react";
import { useNavigate } from "react-router-dom";
import "./CodeClash.css";

export default function ParticipantPage() {
  const navigate = useNavigate();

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
        <p className="prompt">📚 <em>Book Memory Vault</em></p>
        <p className="description">
          Track books <span className="highlight">read and tag them by mood, genre, or impact.</span>
        </p>
        <h3>Choose your level</h3>
        <div className="level-buttons">
          <button className="level-btn" onClick={() => navigate("/compile")}>BEGINNER</button>
          <button className="level-btn" onClick={() => navigate("/compile")}>INTERMEDIATE</button>
          <button className="level-btn" onClick={() => navigate("/compile")}>ADVANCED</button>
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

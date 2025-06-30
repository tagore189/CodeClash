import React from "react";
import "./HostPart.css";

export default function ParticipantPage() {
  return (
    <div className="codeclash-container">
      <header className="header">
        <img src="/logo.jpg" alt="CodeClash Logo" className="logo" />
        <h1>CODECLASH</h1>
        <div className="icons">
          <i className="bell">🔔</i>
          <i className="user">👤</i>
          <i className="menu">☰</i>
        </div>
      </header>

      <hr />

      <main>
        <h2 className="prompt-title">Today's Prompt / Theme -</h2>
        <p className="prompt">
          📚 <em>Book Memory Vault</em>
        </p>
        <p className="description">
          Track books <span className="highlight">read and tag them by mood, genre, or impact.</span>
        </p>

        <h3>Choose your level</h3>
        <div className="level-buttons">
          <button className="level-btn">BEGINNER</button>
          <button className="level-btn">INTERMEDIATE</button>
          <button className="level-btn">ADVANCED</button>
        </div>
      </main>

      <footer>
        <p>Contact Us | About us | Terms and conditions | @website name</p>
      </footer>
    </div>
  );
}

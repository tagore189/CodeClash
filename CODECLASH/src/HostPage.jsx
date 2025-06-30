import React from "react";
import "./HostPart.css";

export default function HostPage() {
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
          🗒️ <em>One-Line-A-Day Journal</em>
        </p>
        <p className="description">
          A minimalist journal that <span className="highlight">only allows one sentence per day.</span>
        </p>

        <h3>Choose your competition level</h3>
        <div className="level-buttons">
          <button className="level-btn">BEGINNER</button>
          <button className="level-btn">INTERMEDIATE</button>
          <button className="level-btn">ADVANCED</button>
          <button className="host-btn">HOST YOUR COMPETITION</button>
        </div>
      </main>

      <footer>
        <p>Contact Us | About us | Terms and conditions | @website name</p>
      </footer>
    </div>
  );
}
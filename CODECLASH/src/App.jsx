import React from 'react';
import { Routes, Route, Link, useNavigate } from 'react-router-dom';
import './CodeClash.css';

const Home = () => {
  const navigate = useNavigate();

  return (
    <div className="app">
      <header className="header">
        <div className="logo-container">
          <div className="logo-box"></div>
          <span className="logo-text">CODECLASH</span>
        </div>
      </header>

      <section className="hero">
        <h1 className="hero-title">RACE TO BUILD<br />INTERACTIVE WEBSITES</h1>
        <p className="hero-subtitle">Gamified storytelling for coders of all levels</p>

        <div className="hero-buttons">
          <button className="action-button" onClick={() => {
            localStorage.setItem("userType", "participant");
            navigate("/login");
          }}>
            JOIN THE RACE
          </button>

          <button className="action-button" onClick={() => {
            localStorage.setItem("userType", "host");
            navigate("/login");
          }}>
            HOST A RACE
          </button>
        </div>
      </section>

      <section id="how-it-works" className="how-it-works">
        <div className="how-container">
          <h2 className="section-heading">How the story based race works?</h2>
          <div className="steps">
            <div className="step">
              <h3 className="highlight-title">&lt;/&gt; Create</h3>
              <p className="step-text">Build a website, your pace, our theme.</p>
            </div>
            <div className="step">
              <h3 className="highlight-title">👤 Compete</h3>
              <p className="step-text">Build better. Build faster. Own the theme.</p>
            </div>
            <div className="step">
              <h3 className="highlight-title">🚀 Evolve</h3>
              <p className="step-text">Adapt. Create. Evolve to lead.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="footer-links">
          <a href="#">Contact Us</a>
          <a href="#">About us</a>
          <a href="#">Terms and conditions</a>
          <a href="#">CodeClash</a>
        </div>
      </footer>
    </div>
  );
};

const App = () => {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  );
};

export default App;

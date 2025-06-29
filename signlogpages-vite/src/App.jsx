import React from 'react';
import { Routes, Route, Link, useNavigate } from 'react-router-dom';
import './App.css';

const Home = () => {
  const navigate = useNavigate();  // Added navigate function here

  return (
    <div className="app">
      <header className="header">
        <div className="logo-container">
          <div className="logo-box"></div>
          <span className="logo-text">CODECLASH</span>
        </div>
      </header>

      <section className="hero">
        <h1 className="hero-title">
          RACE TO BUILD<br />INTERACTIVE WEBSITES
        </h1>
        <p className="hero-subtitle">
          Gamified storytelling for coders of all levels
        </p>

        <div className="hero-buttons">
          <Link to="/join">
            <button className="action-button">JOIN THE RACE</button>
          </Link>
          <button onClick={() => navigate("/login")} className="action-button">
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

const RaceInfo = () => {
  const navigate = useNavigate();

  return (
    <div className="main-content">
      <header className="header">
        <Link to="/" className="logo">
          <span>CODECLASH</span>
        </Link>
      </header>

      <section className="hero-section">
        <h1>Code. Compete. Create.</h1>
        <p>Race to build Interactive websites</p>
      </section>

      <section className="features">
        <div className="feature-card" style={{ backgroundColor: '#3776ab' }}>
          <h3>Themed Challenges</h3>
        </div>
        <div className="feature-card" style={{ backgroundColor: '#c46870' }}>
          <h3>Rate Stories</h3>
        </div>
        <div className="feature-card" style={{ backgroundColor: '#5b7c5e' }}>
          <h3>Evolved Sites</h3>
        </div>
      </section>

      <section className="cta-section">
        <button onClick={() => navigate("/login")} className="action-button">
          GET STARTED WITH CODING
        </button>
      </section>

      <footer className="footer">
        <div className="footer-top-border"></div>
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
      <Route path="/join" element={<RaceInfo />} />
    </Routes>
  );
};

export default App;

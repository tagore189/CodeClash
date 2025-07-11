// src/components/Home.jsx
import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import "../styles/Home.css";

const Home = () => {
  const navigate = useNavigate();

  return (
    <div className="app">
      <header className="header">
        <div className="logo-side-by-side">
          <img src="/logo.jpg" alt="Logo" className="compiler-logo" />
          <span className="logo-text">CODECLASH</span>
        </div>
      </header>

      <section className="hero-section">
        <h1 className="hero-heading">Code. Compete. Create.</h1>
        <p className="hero-subtitle">Race to build Interactive websites</p>
      </section>

      <section className="how-it-works">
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
      </section>

      <section className="cta-area">
        <p className="cta-description">Gamified storytelling for coders of all levels</p>
        <div className="hero-buttons">
          <button
            className="action-button"
            onClick={() => {
              localStorage.setItem("userType", "participant");
              navigate("/login");
            }}
          >
            JOIN THE RACE
          </button>
          <button
            className="action-button"
            onClick={() => {
              localStorage.setItem("userType", "host");
              navigate("/login");
            }}
          >
            HOST A RACE
          </button>
        </div>
      </section>

      <footer className="footer">
        <div className="footer-top-border"></div>
        <div className="footer-links">
          <Link to="/contact">Contact Us</Link>
          <Link to="/about">About Us</Link>
          <Link to="/terms">Terms and Conditions</Link>
        </div>
      </footer>
    </div>
  );
};

export default Home;

import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import "../styles/Home.css";

const Home = () => {
  const navigate = useNavigate();

  return (
    <div className="home-page">
      <header className="header">
        <div className="logo-side-by-side" onClick={() => navigate("/")}>
          <img src="/logo.jpg" alt="Logo" className="compiler-logo" />
          <span className="logo-text">CODECLASH</span>
        </div>
        <div className="home-nav-group">
          <span onClick={() => navigate("/")} className="nav-link">Home</span>
          <span onClick={() => navigate("/contact")} className="nav-link">Contact</span>
          <span onClick={() => navigate("/leaderboard")} className="nav-link">Leaderboard</span>
          <button onClick={() => navigate("/login")} className="home-header-btn">Login</button>
          <button onClick={() => navigate("/signup")} className="home-header-btn">Signup</button>
        </div>
      </header>

      <section className="hero-section">
        <h1 className="hero-heading">Code. Compete. Create.</h1>
        <p className="hero-subtitle">Race to build Interactive websites</p>
      </section>

      <section className="how-it-works">
        <h2 className="section-heading">How the story based race works?</h2>
        <div className="steps">
          <div className="step-box">
            <div className="step">
              <h3 className="highlight-title">&lt;/&gt; Create</h3>
              <p className="step-text">Build a website, your pace, our theme.</p>
            </div>
          </div>
          <div className="step-box">
            <div className="step">
              <h3 className="highlight-title">👤 Compete</h3>
              <p className="step-text">Build better. Build faster. Own the theme.</p>
            </div>
          </div>
          <div className="step-box">
            <div className="step">
              <h3 className="highlight-title">🚀 Evolve</h3>
              <p className="step-text">Adapt. Create. Evolve to lead.</p>
            </div>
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

      <footer className="home-footer">
        <div className="home-footer-content">
          <div className="home-footer-section">
            <h3 className="home-footer-title">CodeClash</h3>
            <p className="home-footer-text">
              A creative coding arena where developers race with imagination and code to build inspiring, interactive experiences.
            </p>
          </div>
          <div className="home-footer-section">
            <h4 className="home-footer-subtitle">Quick Links</h4>
            <Link to="/about">About Us</Link>
            <Link to="/contact">Contact Us</Link>
            <Link to="/terms">Terms & Conditions</Link>
            <Link to="/leaderboard">Leaderboard</Link>
          </div>
          <div className="home-footer-section">
            <h4 className="home-footer-subtitle">Contact Info</h4>
            <p className="home-footer-text">📧 support@codeclash.dev</p>
            <p className="home-footer-text">📞 +91 98765 43210</p>
            <p className="home-footer-copy">© {new Date().getFullYear()} CodeClash. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Home;

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import './App.css';


const Home = () => {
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
          <button className="action-button">HOST A RACE</button>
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

  return (
    <div className="main-content">
      <header className="header">
        <Link to="/" className="logo">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M10 4L2 12L10 20M14 4L22 12L14 20" stroke="#007BFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>CODECLASH</span>
        </Link>
      </header>

      <section className="hero-section">
        <h1>Code. Compete. Create.</h1>
        <p>Race to build Interactive websites</p>
      </section>

      <section className="features">
        <div className="feature-card" style={{ backgroundColor: '#3776ab' }}>
          <div className="icon">
            <svg width="50" height="50" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 20H2V12L16 2L22 8L12 20Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M19 12L12 19" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h3>Themed Challenges</h3>
        </div>
        <div className="feature-card" style={{ backgroundColor: '#c46870' }}>
          <div className="icon">
            <svg width="50" height="50" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M14 9V5C14 4.44772 13.5523 4 13 4H10L8 10V20H19C19.5523 20 20 19.5523 20 19V17C20 16.4477 19.5523 16 19 16H17.8284C17.4764 16 17.1472 15.8553 16.9071 15.6051L14.7369 13.3892C14.2257 12.8662 14 12.1804 14 11.4589V9Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5 20H5.01" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5 12H5.01" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h3>Rate Stories</h3>
        </div>
        <div className="feature-card" style={{ backgroundColor: '#5b7c5e' }}>
          <div className="icon">
            <svg width="50" height="50" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M16 18L22 12L16 6M8 6L2 12L8 18" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h3>Evolved Sites</h3>
        </div>
      </section>

      <section className="cta-section">
        <a href="#" className="cta-button">Get started with coding</a>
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
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/join" element={<RaceInfo />} />
      </Routes>
    </Router>
  );
};

export default App;




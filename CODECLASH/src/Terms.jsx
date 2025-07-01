// src/Terms.jsx
import React from "react";
import { useNavigate } from "react-router-dom";
import "./Terms.css";

const Terms = () => {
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

      <div className="terms-content">
        <h2>Terms and Conditions</h2>
        <p>
          Welcome to CodeClash. By accessing our platform, you agree to comply
          with the following terms and conditions:
        </p>

        <ul>
          <li>Respect the community guidelines.</li>
          <li>Do not engage in plagiarism or unethical coding practices.</li>
          <li>Your data will be handled in accordance with our privacy policy.</li>
          <li>Violation of rules may result in account suspension.</li>
          <li>All rights reserved © CodeClash 2025.</li>
        </ul>

        <button className="level-btn" onClick={() => navigate(-1)}>
          Go Back
        </button>
      </div>

      <footer className="footer">
      <span className="footer-link" onClick={() => navigate("/contact")}>Contact Us</span>
      <span className="footer-link" onClick={() => navigate("/about")}>About Us</span>
      <span className="footer-link" onClick={() => navigate("/terms")}>Terms and Conditions</span>
      <span>@codeclash_coding</span>
    </footer>
    </div>
  );
};

export default Terms;

import React from "react";
import { Link } from "react-router-dom";
import "../Footer.css";

export default function Footer() {
  return (
    <footer className="footer-cc">
      <div className="footer-cc-grid">
        <div className="footer-cc-box">
          <h2 className="footer-cc-title">CodeClash</h2>
          <p className="footer-cc-text">
            A creative coding arena where developers race with imagination and code to build inspiring,
            interactive experiences.
          </p>
        </div>

        <div className="footer-cc-box">
          <h3 className="footer-cc-subtitle">Quick Links</h3>
          <Link to="/about">About Us</Link>
          <Link to="/contact">Contact Us</Link>
          <Link to="/terms">Terms & Conditions</Link>
          <Link to="/leaderboard">Leaderboard</Link>
        </div>

        <div className="footer-cc-box">
          <h3 className="footer-cc-subtitle">Contact Info</h3>
          <p className="footer-cc-text">Email: support@codeclash.com</p>
          <p className="footer-cc-text">Phone: +91-98765-43210</p>
          <p className="footer-cc-text">© {new Date().getFullYear()} CodeClash</p>
        </div>
      </div>
    </footer>
  );
}

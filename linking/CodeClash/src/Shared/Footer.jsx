import React from "react";
import { Link } from "react-router-dom"; // ✅ Import Link
import "../Footer.css";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-description"></div>

      <div className="footer-links">
        <Link to="/contact">Contact Us</Link>         {/* ✅ Correct usage */}
        <Link to="/about">About Us</Link>
        <Link to="/terms">Terms and Conditions</Link>
      </div>
    </footer>
  );
}

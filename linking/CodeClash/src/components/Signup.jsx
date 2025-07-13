import { useState } from "react";
import "../styles/loginsignup.css";
import { useNavigate, Link } from "react-router-dom";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState("");
  const navigate = useNavigate();

  const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const checkPasswordStrength = (pwd) => {
    if (pwd.length < 6) return "Weak";
    if (pwd.match(/[A-Z]/) && pwd.match(/[0-9]/) && pwd.length >= 8) return "Strong";
    return "Medium";
  };

  const handleSignup = () => {
    if (!email || !password) {
      alert("Please fill in all fields.");
    } else if (!validEmail(email)) {
      alert("Please enter a valid email address.");
    } else if (password.length < 8) {
      alert("Password should be at least 8 characters long.");
    } else {
      alert(`Account created for ${email}`);
      const userType = localStorage.getItem("userType");
      navigate(userType === "host" ? "/host" : "/prompt");
    }
  };

  return (
    <div className="signup-wrapper">
      {/* Header */}
      <header className="signup-header">
        <div className="logo-group" onClick={() => navigate("/")}>
          <img src="/logo.jpg" alt="Logo" className="logo-img" />
          <span className="logo-text">CODECLASH</span>
        </div>
        <div className="nav-group">
          <span onClick={() => navigate("/")} className="nav-link">Home</span>
          <span onClick={() => navigate("/about")} className="nav-link">About</span>
          <span onClick={() => navigate("/leaderboard")} className="nav-link">Leaderboard</span>
          <button onClick={() => navigate("/login")} className="nav-btn">Login</button>
        </div>
      </header>

      {/* Form */}
      <div className="auth-box">
        <div className="social-buttons">
          <button onClick={() => alert("Google Signup coming soon!")}>
            <img src="/google.webp" height="20" alt="Google" /> Google
          </button>
          <button onClick={() => alert("GitHub Signup coming soon!")}>
            <img src="/github.png" height="20" alt="GitHub" /> GitHub
          </button>
        </div>

        <div className="divider"><span>OR</span></div>

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={!validEmail(email) && email ? "input-error" : ""}
        />

        <input
          type={showPassword ? "text" : "password"}
          placeholder="Password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setPasswordStrength(checkPasswordStrength(e.target.value));
          }}
        />

        {password && (
          <p style={{
            fontSize: "14px",
            marginTop: "5px",
            textAlign: "left",
            color:
              passwordStrength === "Weak" ? "#ff4d4d" :
              passwordStrength === "Medium" ? "#ffc107" :
              "#4caf50"
          }}>
            Password Strength: {passwordStrength}
          </p>
        )}

        <button onClick={() => setShowPassword(!showPassword)}>
          {showPassword ? "Hide Password" : "Show Password"}
        </button>

        <button
          onClick={handleSignup}
          disabled={!validEmail(email) || password.length < 8}
        >
          Sign up for free
        </button>

        <p style={{ fontSize: "12px", color: "#aaa" }}>
          By signing up, I agree to the terms and conditions.
        </p>
        <p>
          Already have an account?{" "}
          <span className="link" onClick={() => navigate("/login")}>Log in</span>
        </p>
      </div>

      {/* Footer */}
      <footer className="shared-footer">
        <div className="shared-footer-content">
          <div className="shared-footer-section">
            <h3 className="shared-footer-title">CodeClash</h3>
            <p className="shared-footer-text">
              A creative coding arena where developers race with imagination and code to build inspiring, interactive experiences.
            </p>
          </div>
          <div className="shared-footer-section">
            <h4 className="shared-footer-subtitle">Quick Links</h4>
            <Link to="/about">About Us</Link>
            <Link to="/contact">Contact Us</Link>
            <Link to="/terms">Terms & Conditions</Link>
            <Link to="/leaderboard">Leaderboard</Link>
          </div>
          <div className="shared-footer-section">
            <h4 className="shared-footer-subtitle">Contact Info</h4>
            <p className="shared-footer-text">📧 support@codeclash.dev</p>
            <p className="shared-footer-text">📞 +91 98765 43210</p>
            <p className="shared-footer-copy">© {new Date().getFullYear()} CodeClash. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

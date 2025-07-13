import { useState, useEffect } from "react";
import "../styles/loginsignup.css";
import { useNavigate, Link } from "react-router-dom";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (window.location.pathname === "/login" && localStorage.getItem("loggedIn") === "true") {
      const userType = localStorage.getItem("userType");
      navigate(userType === "host" ? "/host" : "/prompt");
    }
  }, [navigate]);

  const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleLogin = () => {
    if (!email || !password) {
      alert("Please fill in all fields.");
    } else if (!validEmail(email)) {
      alert("Please enter a valid email address.");
    } else if (email === "test@example.com" && password === "12345678") {
      setLoading(true);
      setTimeout(() => {
        alert("Login successful!");
        localStorage.setItem("loggedIn", "true");
        const userType = localStorage.getItem("userType");
        navigate(userType === "host" ? "/host" : "/prompt");
      }, 1000);
    } else {
      alert("Invalid credentials. Try 'test@example.com' and '12345678'.");
    }
  };

  return (
    <div className="login-wrapper">
      {/* Header */}
      <header className="login-header">
        <div className="logo-group" onClick={() => navigate("/")}>
          <img src="/logo.jpg" alt="Logo" className="logo-img" />
          <span className="logo-text">CODECLASH</span>
        </div>
        <div className="nav-group">
          <span onClick={() => navigate("/")} className="nav-link">Home</span>
          <span onClick={() => navigate("/about")} className="nav-link">About</span>
          <span onClick={() => navigate("/leaderboard")} className="nav-link">Leaderboard</span>
          <button onClick={() => navigate("/signup")} className="nav-btn">Signup</button>
        </div>
      </header>

      {/* Form */}
      <div className="auth-box">
        <div className="social-buttons">
          <button onClick={() => alert("Google Login coming soon!")}>
            <img src="/google.webp" height="20" alt="Google" /> Google
          </button>
          <button onClick={() => alert("GitHub Login coming soon!")}>
            <img src="/github.png" height="20" alt="GitHub" /> GitHub
          </button>
        </div>

        <div className="divider"><span>OR</span></div>

        <input
          type="email"
          placeholder="example@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={!validEmail(email) && email ? "input-error" : ""}
        />

        <input
          type={showPassword ? "text" : "password"}
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <button onClick={() => setShowPassword(!showPassword)}>
          {showPassword ? "Hide Password" : "Show Password"}
        </button>

        <button
          onClick={handleLogin}
          disabled={!validEmail(email) || password.length < 8 || loading}
        >
          {loading ? "Logging in..." : "Log in"}
        </button>

        <p>
          <a href="#" className="link" onClick={() => alert("Password reset link sent!")}>
            Reset Password
          </a>
        </p>
        <p>
          Need an account?{" "}
          <span className="link" onClick={() => navigate("/signup")}>Sign up</span>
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

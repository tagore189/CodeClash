import { useState, useEffect } from "react";
import "./CodeClash.css";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (localStorage.getItem("loggedIn") === "true") {
      const userType = localStorage.getItem("userType");
      navigate(userType === "host" ? "/host" : "/participant");
    }
  }, [navigate]);

  const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const checkPasswordStrength = (pwd) => {
    if (pwd.length < 6) return "Weak";
    if (pwd.match(/[A-Z]/) && pwd.match(/[0-9]/) && pwd.length >= 8) return "Strong";
    return "Medium";
  };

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
        navigate(userType === "host" ? "/host" : "/participant");
      }, 1000);
    } else {
      alert("Invalid credentials. Try 'test@example.com' and '12345678'.");
    }
  };

  return (
    <div>
      <header className="header">
        <div className="logo-section">
          <img src="logo.jpg" alt="CodeClash Logo" className="logo-img" />
          <h1>CODECLASH</h1>
        </div>
      </header>

      <div className="auth-container">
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
          onChange={(e) => {
            setPassword(e.target.value);
            setPasswordStrength(checkPasswordStrength(e.target.value));
          }}
        />

        {password && (
          <p className={`strength ${passwordStrength.toLowerCase()}`}>
            Password Strength: {passwordStrength}
          </p>
        )}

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
        <p>Need an account? <a href="/signup" className="link">Sign up</a></p>
      </div>

      <footer className="footer">
      <span className="footer-link" onClick={() => navigate("/contact")}>Contact Us</span>
      <span className="footer-link" onClick={() => navigate("/about")}>About Us</span>
      <span className="footer-link" onClick={() => navigate("/terms")}>Terms and Conditions</span>
      <span>@codeclash_coding</span>
    </footer>
    </div>
  );
}

import { useState, useEffect } from "react";
import "../styles/loginsignup.css";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react"; // Lucide icons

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

        {/* Password input with icon */}
        <div style={{ position: "relative", width: "100%" }}>
          <input
            type={showPassword ? "text" : "password"}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ width: "100%", paddingRight: "36px" }}
          />
          <div
            onClick={() => setShowPassword(!showPassword)}
            style={{
              position: "absolute",
              top: "50%",
              right: "10px",
              transform: "translateY(-50%)",
              cursor: "pointer",
              color: "#666"
            }}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </div>
        </div>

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
    </div>
  );
}

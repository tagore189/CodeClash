import { useState } from "react";
import "../styles/loginsignup.css";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";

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

        {/* Password with eye icon */}
        <div style={{ position: "relative", width: "100%" }}>
          <input
            type={showPassword ? "text" : "password"}
            placeholder="Password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setPasswordStrength(checkPasswordStrength(e.target.value));
            }}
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
    </div>
  );
}

import { useState } from "react";
import "../styles/loginsignup.css";
import { useNavigate } from "react-router-dom";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";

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
    <div className="page-wrapper">
      <Header />
      
      <div className="page-content">
        <div className="auth-container">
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
            <p className={`strength ${passwordStrength.toLowerCase()}`}>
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
      </div>

      <Footer />
    </div>
  );
}

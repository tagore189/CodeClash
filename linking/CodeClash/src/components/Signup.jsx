import { useState } from "react";
import "../styles/loginsignup.css";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import API_BASES from "../api/apiConfig"; // ✅ correct import
import Header from "../Shared/Header";
import { csrfHeaders, setCsrfToken } from "../api/csrf";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const navigate = useNavigate();

  const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const checkPasswordStrength = (pwd) => {
    if (pwd.length < 6) return "Weak";
    if (pwd.match(/[A-Z]/) && pwd.match(/[0-9]/) && pwd.length >= 8) return "Strong";
    return "Medium";
  };

  const handleGoogleSignup = async () => {
    try {
      const res = await fetch(`${API_BASES.codeclash}/auth/google`, {
        method: "POST",
        credentials: "include",
        headers: await csrfHeaders(),
      });
      const data = await res.json();
      
      if (res.ok) {
        // Redirect to Google OAuth
        window.location.href = data.authUrl;
      } else {
        setErrorMsg("Google signup failed. Please try again.");
      }
    } catch (err) {
      setErrorMsg("Server error. Please try again later.");
      console.error("Google signup error:", err);
    }
  };

  const handleSignup = async () => {
    setErrorMsg("");

    if (!email || !password) {
      setErrorMsg("Please fill in all fields.");
      return;
    }

    if (!validEmail(email)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setErrorMsg("Password should be at least 8 characters long.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_BASES.codeclash}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await csrfHeaders()) },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (res.ok) {
        localStorage.setItem("loggedIn", "true");
        setCsrfToken(data.csrfToken || null);
        if (data.token) localStorage.setItem("token", data.token);
        else localStorage.removeItem("token");
        localStorage.setItem("userType", data.role || "participant");
        localStorage.setItem("email", email);
        const postAuth = localStorage.getItem("postAuthRedirect");
        if (postAuth) {
          try { localStorage.removeItem("postAuthRedirect"); } catch {
            // Storage cleanup is best-effort.
          }
          navigate(postAuth);
        } else {
          navigate(data.redirect || "/");
        }
      } else {
        setErrorMsg(data.message || "Signup failed. Please try again.");
      }
    } catch (err) {
      setErrorMsg("Server error. Please try again later.");
      console.error("Signup error:", err);
    }
    setLoading(false);
  };

  return (
    <div className="signup-wrapper">
      <Header />

      <div className="auth-box">
        <p style={{ color: '#94a3b8', marginBottom: '20px' }}>
          Create a participant account. Host access is provisioned by an administrator.
        </p>
        <div className="social-buttons">
          <button onClick={handleGoogleSignup}>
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

        {/* Password with eye toggle */}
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
              color: "#666",
            }}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </div>
        </div>

        {password && (
          <p
            style={{
              fontSize: "14px",
              marginTop: "5px",
              textAlign: "left",
              color:
                passwordStrength === "Weak"
                  ? "#ff4d4d"
                  : passwordStrength === "Medium"
                  ? "#ffc107"
                  : "#4caf50",
            }}
          >
            Password Strength: {passwordStrength}
          </p>
        )}

        {errorMsg && (
          <div style={{ color: "red", fontSize: "14px", margin: "8px 0" }}>
            {errorMsg}
          </div>
        )}

        <button
          onClick={handleSignup}
          disabled={!validEmail(email) || password.length < 8 || loading}
        >
          {loading ? "Signing up..." : "Sign up for free"}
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

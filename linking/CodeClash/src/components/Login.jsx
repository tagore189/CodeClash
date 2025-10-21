import { useState, useEffect } from "react";
import "../styles/loginsignup.css";
import { useNavigate, useLocation } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import API_BASES from "../api/apiConfig"; // ✅ correct base config

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const fromHome = location.state?.fromHome || false;

  useEffect(() => {
    if (
      window.location.pathname === "/login" &&
      localStorage.getItem("loggedIn") === "true"
    ) {
      const userType = localStorage.getItem("userType");
      navigate(userType === "host" ? "/host" : "/prompt");
    }
  }, [navigate]);

  const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleGoogleLogin = async () => {
    const userType = localStorage.getItem("userType");
    if (!userType) {
      setErrorMsg("User type not selected. Please go back and choose host/participant.");
      return;
    }

    try {
      const res = await fetch(`${API_BASES.codeclash}/auth/google?userType=${userType}`);
      const data = await res.json();
      
      if (res.ok) {
        // Redirect to Google OAuth
        window.location.href = data.authUrl;
      } else {
        setErrorMsg("Google login failed. Please try again.");
      }
    } catch (err) {
      setErrorMsg("Server error. Please try again later.");
      console.error("Google login error:", err);
    }
  };

  const handleGithubLogin = async () => {
    const userType = localStorage.getItem("userType");
    if (!userType) {
      setErrorMsg("User type not selected. Please go back and choose host/participant.");
      return;
    }
    try {
      const res = await fetch(`${API_BASES.codeclash}/auth/github?userType=${userType}`);
      const data = await res.json();
      if (res.ok) {
        window.location.href = data.authUrl;
      } else {
        setErrorMsg(data.message || "GitHub login failed. Please try again.");
      }
    } catch (err) {
      setErrorMsg("Server error. Please try again later.");
      console.error("GitHub login error:", err);
    }
  };

  const handleLogin = async () => {
    setErrorMsg("");
    if (!email || !password) {
      setErrorMsg("Please fill in all fields.");
      return;
    } else if (!validEmail(email)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    const userType = localStorage.getItem("userType"); // host | participant
    if (!userType) {
      setErrorMsg("User type not selected. Please go back and choose host/participant.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_BASES.codeclash}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, userType }),
      });

      const data = await res.json();

      if (res.ok) {
        localStorage.setItem("loggedIn", "true");
        localStorage.setItem("token", data.token);
        localStorage.setItem("userType", userType);
        // Persist account identifiers
        if (email) localStorage.setItem("email", email);
        if (data?.user?.username || data?.user?.name) {
          localStorage.setItem("username", data.user.username || data.user.name);
        }
        // Honor post-auth redirect if set
        const postAuth = localStorage.getItem("postAuthRedirect");
        if (postAuth) {
          try { localStorage.removeItem("postAuthRedirect"); } catch (_) {}
          navigate(postAuth);
        } else {
          navigate(data.redirect); // "/host" or "/prompt"
        }
      } else {
        setErrorMsg(data.message || "Login failed. Please try again.");
      }
    } catch (err) {
      setErrorMsg("Server error. Please try again later.");
      console.error("Login error:", err);
    }
    setLoading(false);
  };

  return (
    <div className="login-wrapper">
      {/* Header */}
      <header className="login-header">
        <div className="logo-group" onClick={() => navigate("/")}>
          <img src="/Logofinal.png" alt="Logo" className="logo-img" />
          <span className="logo-text">CODECLASH</span>
        </div>
        <div className="nav-group">
          <span onClick={() => navigate("/")} className="nav-link">Home</span>
          <span onClick={() => navigate("/about")} className="nav-link">About</span>
          <span onClick={() => navigate("/leaderboard")} className="nav-link">Leaderboard</span>
          <button onClick={() => navigate("/signup", { state: { fromHome } })} className="nav-btn">Signup</button>
        </div>
      </header>

      {/* Form */}
      <div className="auth-box">
        <div className="social-buttons">
          <button onClick={handleGoogleLogin}>
            <img src="/google.webp" height="20" alt="Google" /> Google
          </button>
          <button onClick={handleGithubLogin}>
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
              color: "#666",
            }}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </div>
        </div>

        {errorMsg && (
          <div style={{ color: "red", fontSize: "14px", margin: "8px 0" }}>
            {errorMsg}
          </div>
        )}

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
          <span className="link" onClick={() => navigate("/signup", { state: { fromHome } })}>Sign up</span>
        </p>
      </div>
    </div>
  );
}

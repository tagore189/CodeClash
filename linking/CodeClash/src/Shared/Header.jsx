import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../Header.css";
import profileImg from "../assets/i.png"; // Replace with your profile image
import { useFeatureConfig } from "../featureConfig";
import API_BASES from "../api/apiConfig";
import { csrfHeaders, setCsrfToken } from "../api/csrf";

const Header = () => {
  const featureConfig = useFeatureConfig();
  const navigate = useNavigate();
  const location = useLocation();

  // Check if user is logged in and their role
  const isLoggedIn = localStorage.getItem("loggedIn") === "true";
  const userType = localStorage.getItem("userType");
  const isParticipant = userType === "participant";
  const isHost = userType === "host";
  const email = localStorage.getItem("email") || "";
  const keyFor = (base, id) => `${base}:${id || ""}`;
  const username = localStorage.getItem(keyFor("username", email)) || localStorage.getItem("username") || "";
  const profileImage = localStorage.getItem(keyFor("profileImage", email)) || profileImg;

  // Hide auth controls for home, login, and signup pages
  const hideForPaths = ["/", "/login", "/signup"];
  const showAuthControls = !hideForPaths.includes(location.pathname);

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASES.codeclash}/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: await csrfHeaders(),
      });
    } catch {
      // Clear the browser state even if the server is unavailable.
    }
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("userType");
    localStorage.removeItem("token");
    localStorage.removeItem("email");
    setCsrfToken(null);
    navigate("/");
  };

  return (
    <header className="header">
      <div className="logo-section" onClick={() => navigate("/")}>
        <img src="/Logochat.png" alt="Logo" className="logo" />
        <span className="logo-text">CODECLASH</span>
      </div>

      <div className="header-right-group">
        <div className="nav-links">
          <span onClick={() => navigate("/prompt")}>Contests</span>
          {featureConfig.resolved && featureConfig.productArenaEnabled && (
            <span onClick={() => navigate("/product-arena")}>Product Arena</span>
          )}
          <span onClick={() => navigate("/about")}>About</span>
          <span onClick={() => navigate("/leaderboard")}>Leaderboard</span>
          <span onClick={() => navigate("/contact")}>Contact</span>
          {isLoggedIn && isHost && (
            <span 
              onClick={() => navigate("/host")}
              style={{ color: '#60a5fa', fontWeight: 'bold' }}
            >
              Host Dashboard
            </span>
          )}
        </div>

        {showAuthControls && (
          <>
            {isLoggedIn ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span
                    style={{
                      fontSize: '12px',
                      color: isHost ? '#60a5fa' : '#10b981',
                      fontWeight: 'bold',
                      textTransform: 'uppercase'
                    }}
                  >
                    {isHost ? 'Host' : isParticipant ? 'Participant' : 'User'}{username ? ` • ${username}` : ''}
                  </span>
                  <img
                    src={profileImage}
                    alt="Profile"
                    className="profile-icon"
                    onClick={() => navigate("/profile")}
                    style={{ cursor: "pointer" }}
                  />
                </div>
                <button className="logout-btn" onClick={handleLogout}>
                  Logout
                </button>
              </>
            ) : (
              <>
                <button 
                  className="header-login-btn" 
                  onClick={() => navigate("/login")}
                >
                  Login
                </button>
                <button 
                  className="header-signup-btn" 
                  onClick={() => navigate("/signup")}
                >
                  Signup
                </button>
              </>
            )}
          </>
        )}
      </div>
    </header>
  );
};

export default Header;

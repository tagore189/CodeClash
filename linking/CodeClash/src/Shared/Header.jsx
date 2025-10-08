import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../Header.css";
import profileImg from "../assets/i.png"; // Replace with your profile image

const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Check if user is logged in and their role
  const isLoggedIn = localStorage.getItem("loggedIn") === "true";
  const userType = localStorage.getItem("userType");
  const isParticipant = userType === "participant";
  const isHost = userType === "host";
  
  // Hide auth controls only for login/signup pages
  const hideForPaths = ["/login", "/signup"];
  const showAuthControls = !hideForPaths.includes(location.pathname);

  const handleLogout = () => {
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("userType");
    localStorage.removeItem("token");
    navigate("/");
  };

  return (
    <header className="header">
      <div className="logo-section" onClick={() => navigate("/")}>
        <img src="/logo.jpg" alt="Logo" className="logo" />
        <span className="logo-text">CODECLASH</span>
      </div>

      <div className="header-right-group">
        <div className="nav-links">
          <span onClick={() => navigate("/prompt")}>Home</span>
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
                    {isHost ? 'Host' : isParticipant ? 'Participant' : 'User'}
                  </span>
                  <img
                    src={profileImg}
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

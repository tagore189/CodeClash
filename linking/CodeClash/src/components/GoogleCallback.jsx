import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASES from "../api/apiConfig";

export default function GoogleCallback() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    // Guard against double-execution in React 18 Strict Mode (dev only)
    const ranRef = (GoogleCallback.__ranRef ||= { current: false });
    if (ranRef.current) return;
    ranRef.current = true;

    // Early exit if user is already authenticated to avoid flashing an error screen
    const alreadyLoggedIn = localStorage.getItem("loggedIn") === "true";
    const userType = localStorage.getItem("userType");
    if (alreadyLoggedIn && userType) {
      navigate(userType === "host" ? "/host" : "/prompt", { replace: true });
      return;
    }

    const handleGoogleCallback = async () => {
      try {
        // Get the authorization code from URL parameters
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const state = urlParams.get('state'); // This contains the userType

        if (!code) {
          setError("No authorization code received from Google.");
          setLoading(false);
          return;
        }

        if (!state || !['host', 'participant'].includes(state)) {
          setError("Invalid user type received.");
          setLoading(false);
          return;
        }

        // Send the code to backend
        const response = await fetch(`${API_BASES.codeclash}/auth/google/callback`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            code: code,
            userType: state
          }),
        });

        const data = await response.json();

        if (response.ok) {
          // Store authentication data
          localStorage.setItem("loggedIn", "true");
          localStorage.setItem("token", data.token);
          localStorage.setItem("userType", data.user.role);
          
          // Redirect to appropriate page
          const postAuth = localStorage.getItem("postAuthRedirect");
          if (postAuth) {
            try { localStorage.removeItem("postAuthRedirect"); } catch (_) {}
            navigate(postAuth, { replace: true });
          } else {
            navigate(data.redirect, { replace: true });
          }
          return; // Prevent fallback render
        } else {
          setError(data.message || "Google authentication failed.");
        }
      } catch (err) {
        console.error("Google callback error:", err);
        setError("An error occurred during Google authentication.");
      } finally {
        setLoading(false);
      }
    };

    handleGoogleCallback();
  }, [navigate]);

  if (loading) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        flexDirection: 'column',
        gap: '20px'
      }}>
        <div style={{
          width: '50px',
          height: '50px',
          border: '4px solid #f3f3f3',
          borderTop: '4px solid #007bff',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}></div>
        <p>Completing Google authentication...</p>
        <style>
          {`
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          `}
        </style>
      </div>
    );
  }

  if (error && localStorage.getItem("loggedIn") !== "true") {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        flexDirection: 'column',
        gap: '20px',
        textAlign: 'center',
        padding: '20px'
      }}>
        <h2 style={{ color: '#dc3545' }}>Authentication Failed</h2>
        <p style={{ color: '#666', marginBottom: '20px' }}>{error}</p>
        <button
          onClick={() => navigate('/login')}
          style={{
            padding: '10px 20px',
            backgroundColor: '#007bff',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            fontSize: '16px'
          }}
        >
          Back to Login
        </button>
      </div>
    );
  }

  return null;
}
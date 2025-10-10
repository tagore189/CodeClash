import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASES from "../api/apiConfig";

export default function GitHubCallback() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const handleGithubCallback = async () => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const state = urlParams.get('state'); // contains userType

        if (!code) {
          setError("No authorization code received from GitHub.");
          setLoading(false);
          return;
        }
        if (!state || !['host', 'participant'].includes(state)) {
          setError("Invalid user type received.");
          setLoading(false);
          return;
        }

        const response = await fetch(`${API_BASES.codeclash}/auth/github/callback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, userType: state })
        });
        const data = await response.json();

        if (response.ok) {
          localStorage.setItem("loggedIn", "true");
          localStorage.setItem("token", data.token);
          localStorage.setItem("userType", data.user.role);
          navigate(data.redirect);
        } else {
          setError(data.message || "GitHub authentication failed.");
        }
      } catch (err) {
        console.error("GitHub callback error:", err);
        setError("An error occurred during GitHub authentication.");
      } finally {
        setLoading(false);
      }
    };

    handleGithubCallback();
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
          borderTop: '4px solid #000',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}></div>
        <p>Completing GitHub authentication...</p>
        <style>{`
          @keyframes spin { 0% { transform: rotate(0deg);} 100% { transform: rotate(360deg);} }
        `}</style>
      </div>
    );
  }

  if (error) {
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
        <button onClick={() => navigate('/login')} style={{
          padding: '10px 20px', backgroundColor: '#000', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontSize: '16px'
        }}>Back to Login</button>
      </div>
    );
  }

  return null;
}

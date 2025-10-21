import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASES from "../api/apiConfig";

export default function GitHubCallback() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    // Guard against double-execution in React 18 Strict Mode (dev only)
    const ranRef = (GitHubCallback.__ranRef ||= { current: false });
    if (ranRef.current) return;
    ranRef.current = true;

    // If the user is already logged in (e.g., from a previous successful auth),
    // redirect them immediately to avoid showing a misleading error screen.
    const alreadyLoggedIn = localStorage.getItem("loggedIn") === "true";
    const userType = localStorage.getItem("userType");
    if (alreadyLoggedIn && userType) {
      navigate(userType === "host" ? "/host" : "/prompt", { replace: true });
      return;
    }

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
          if (data?.user?.email) {
            localStorage.setItem("email", data.user.email);
          }
          if (data?.user?.username || data?.user?.name) {
            localStorage.setItem("username", data.user.username || data.user.name);
          }
          const postAuth = localStorage.getItem("postAuthRedirect");
          if (postAuth) {
            try { localStorage.removeItem("postAuthRedirect"); } catch (_) {}
            navigate(postAuth, { replace: true });
          } else {
            navigate(data.redirect, { replace: true });
          }
          return; // Ensure we don't briefly render the fallback UI
        } else {
          // Redirect to login on failure to avoid flashing an error UI on the callback route
          navigate('/login', { replace: true });
          return;
        }
      } catch (err) {
        console.error("GitHub callback error:", err);
        // Redirect to login on exception as well
        navigate('/login', { replace: true });
        return;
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

  // Never render an error screen on the callback route; failures are redirected to /login.
  if (error) return null;

  return null;
}

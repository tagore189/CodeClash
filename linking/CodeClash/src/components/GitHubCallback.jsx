import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASES from "../api/apiConfig";
import { csrfHeaders, setCsrfToken } from "../api/csrf";
import { notifyAuthDisplayChanged } from "../context/authDisplay";

export default function GitHubCallback() {
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    // Guard against double-execution in React 18 Strict Mode (dev only)
    const ranRef = (GitHubCallback.__ranRef ||= { current: false });
    if (ranRef.current) return;
    ranRef.current = true;

    const handleGithubCallback = async () => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const state = urlParams.get('state');
        const providerError = urlParams.get('error');

        window.history.replaceState({}, "", window.location.pathname);

        const response = await fetch(`${API_BASES.codeclash}/auth/github/callback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await csrfHeaders()) },
          credentials: "include",
          body: JSON.stringify({
            code,
            state,
            providerError: Boolean(providerError),
          })
        });
        const data = await response.json();

        if (response.ok) {
          localStorage.setItem("loggedIn", "true");
          if (data.token) localStorage.setItem("token", data.token);
          else localStorage.removeItem("token");
          setCsrfToken(data.csrfToken);
          localStorage.setItem("userType", data.user.role);
          if (data?.user?.email) {
            localStorage.setItem("email", data.user.email);
          }
          if (data?.user?.username || data?.user?.name) {
            localStorage.setItem("username", data.user.username || data.user.name);
          }
          notifyAuthDisplayChanged();
          const postAuth = localStorage.getItem("postAuthRedirect");
          if (postAuth) {
            try { localStorage.removeItem("postAuthRedirect"); } catch {
              // Storage cleanup is best-effort.
            }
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
      } catch {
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
  return null;
}

import { Button, Spinner } from "./ui/components";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASES from "../api/apiConfig";
import { csrfHeaders, setCsrfToken } from "../api/csrf";
import { notifyAuthDisplayChanged } from "../context/authDisplay";

export default function GitHubCallback() {
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const ranRef = useRef(false);
  useEffect(() => {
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

  if (loading) return <main className="cc-route-status" role="status"><Spinner decorative />Completing GitHub sign in...</main>;
  return null;
}

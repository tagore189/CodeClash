import { Button, Spinner } from "./ui/components";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASES from "../api/apiConfig";
import { csrfHeaders, setCsrfToken } from "../api/csrf";
import { notifyAuthDisplayChanged } from "../context/authDisplay";

export default function GoogleCallback() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const ranRef = useRef(false);
  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const handleGoogleCallback = async () => {
      try {
        // Get the authorization code from URL parameters
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const state = urlParams.get('state');
        const providerError = urlParams.get('error');

        window.history.replaceState({}, "", window.location.pathname);

        const response = await fetch(`${API_BASES.codeclash}/auth/google/callback`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(await csrfHeaders()),
          },
          credentials: "include",
          body: JSON.stringify({
            code,
            state,
            providerError: Boolean(providerError),
          }),
        });

        const data = await response.json();

        if (response.ok) {
          // Store authentication data
          localStorage.setItem("loggedIn", "true");
          if (data.token) localStorage.setItem("token", data.token);
          else localStorage.removeItem("token");
          setCsrfToken(data.csrfToken);
          localStorage.setItem("userType", data.user.role);
          notifyAuthDisplayChanged();
          
          // Redirect to appropriate page
          const postAuth = localStorage.getItem("postAuthRedirect");
          if (postAuth) {
            try { localStorage.removeItem("postAuthRedirect"); } catch {
              // Storage cleanup is best-effort.
            }
            navigate(postAuth, { replace: true });
          } else {
            navigate(data.redirect, { replace: true });
          }
          return; // Prevent fallback render
        } else {
          setError(providerError
            ? "Google authentication was denied."
            : data.message || "Google authentication failed.");
        }
      } catch {
        setError("An error occurred during Google authentication.");
      } finally {
        setLoading(false);
      }
    };

    handleGoogleCallback();
  }, [navigate]);

  if (loading) return <main className="cc-route-status" role="status"><Spinner decorative />Completing Google sign in...</main>;
  if (error && localStorage.getItem("loggedIn") !== "true") return <main className="cc-route-failure" role="alert"><h1>Sign in failed</h1><p>{error}</p><Button onClick={() => navigate("/login")}>Back to login</Button></main>;
  return null;
}

import { authDestination } from "../lib/authDestination";
import { Button, Spinner } from "./ui/components";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASES, { legacyAuthHeaders } from "../api/apiConfig";
import { csrfHeaders, setCsrfToken } from "../api/csrf";
import { notifyAuthDisplayChanged } from "../context/authDisplay";

export default function GitHubCallback() {
  const [loading, setLoading] = useState(true);
  const [needsLink, setNeedsLink] = useState(false);
  const [error, setError] = useState("");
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
          headers: legacyAuthHeaders({ 'Content-Type': 'application/json', ...(await csrfHeaders()) }),
          credentials: "include",
          body: JSON.stringify({
            code,
            state,
            providerError: Boolean(providerError),
          })
        });
        const data = await response.json();

        if (response.ok && data.linked) {
          notifyAuthDisplayChanged();
          navigate("/profile", { replace: true });
          return;
        }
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
          navigate(authDestination(data.redirect, false, "GitHub"), { replace: true });
          return;
        }
        setNeedsLink(data.code === "GITHUB_LINK_REQUIRED");
        setError(data.message || "GitHub sign-in failed. Please try again.");
      } catch {
        setError("Unable to complete GitHub sign-in. Check your connection and try again.");
      } finally {
        setLoading(false);
      }
    };

    handleGithubCallback();
  }, [navigate]);

  if (loading) return <main className="cc-route-status" role="status"><Spinner decorative />Completing GitHub sign in...</main>;
  if (!error) return null;
  return (
    <main className="cc-route-failure" role="alert">
      <h1>GitHub sign-in failed</h1>
      <p>{error}</p>
      {needsLink ? <Button onClick={() => {
        sessionStorage.setItem("githubProfile", String(Date.now() + 600000));
        navigate("/login", { replace: true });
      }}>Sign in to connect GitHub</Button> :
        <Button onClick={() => navigate("/login", { replace: true })}>Back to login</Button>}
      {localStorage.getItem("loggedIn") === "true" && (
        <Button onClick={() => navigate("/profile", { replace: true })}>Back to profile</Button>
      )}
    </main>
  );
}

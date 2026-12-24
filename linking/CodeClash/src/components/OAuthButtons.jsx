import { rememberOAuthDestination } from "../lib/authDestination";
import { useState } from "react";
import { useFeatureConfig } from "../featureConfig";
import { csrfHeaders } from "../api/csrf";
import API_BASES from "../api/apiConfig";
import { Button } from "./ui/components";

export default function OAuthButtons({ disabled, onError }) {
  const { googleEnabled, githubEnabled } = useFeatureConfig();
  const [pending, setPending] = useState(false);
  if (!googleEnabled && !githubEnabled) return null;

  async function start(provider) {
    if (pending || disabled) return;
    setPending(true);
    onError("");
    try {
      const response = await fetch(API_BASES.codeclash + "/auth/" + provider.toLowerCase(), {
        method: "POST", credentials: "include", headers: await csrfHeaders(),
      });
      if (!response.ok) throw new Error();
      const { authUrl } = await response.json();
      const url = new URL(authUrl);
      const expected = provider === "Google" ? "https://accounts.google.com" : "https://github.com";
      if (url.origin !== expected) throw new Error();
      rememberOAuthDestination(provider, window.location.search);
      window.location.assign(url.href);
    } catch {
      onError(provider + " sign-in is unavailable. Try again later or use email and password.");
      setPending(false);
    }
  }

  return <>
    <hr className="auth-divider" />
    <span className="auth-divider-text">Or continue with</span>
    <div className="auth-social">
      {[[googleEnabled, "Google", "/google.webp"], [githubEnabled, "GitHub", "/github.png"]]
        .map(([enabled, provider, icon]) => enabled && (
          <Button key={provider} type="button" variant="secondary" size="lg" disabled={disabled || pending}
            onClick={() => start(provider)} className="auth-social-button">
            <img src={icon} height="20" alt="" /> {provider}
          </Button>
        ))}
    </div>
  </>;
}

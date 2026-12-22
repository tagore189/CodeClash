import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthDisplayContext, AUTH_DISPLAY_EVENT } from "./authDisplay";
import { fetchVerifiedIdentity } from "./authDisplayApi";
import { csrfHeaders, setCsrfToken } from "../api/csrf";
import { useFeatureConfig } from "../featureConfig";

export function AuthDisplayProvider({ children }) {
  const featureConfig = useFeatureConfig();
  const [auth, setAuth] = useState({ status: "loading", user: null });

  const refreshAuth = useCallback(async () => {
    setAuth({ status: "loading", user: null });
    try {
      const user = await fetchVerifiedIdentity();
      if (!user) {
        setAuth({ status: "anonymous", user: null });
        return null;
      }
      setAuth({ status: "authenticated", user });
      return user;
    } catch {
      setAuth({ status: "unavailable", user: null });
      return null;
    }
  }, []);

  useEffect(() => {
    if (!featureConfig.resolved) return undefined;
    const shouldVerify = hasAuthHint() || featureConfig.authenticationMode === "session-cookie";
    if (shouldVerify) void refreshAuth();
    else setAuth({ status: "anonymous", user: null });
    return undefined;
  }, [featureConfig.resolved, featureConfig.authenticationMode, refreshAuth]);

  useEffect(() => {
    if (!featureConfig.resolved) return undefined;
    const onAuthChange = () => { void refreshAuth(); };
    const onStorage = (event) => {
      if (!event.key || ["loggedIn", "token", "userType"].includes(event.key)) onAuthChange();
    };
    window.addEventListener(AUTH_DISPLAY_EVENT, onAuthChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(AUTH_DISPLAY_EVENT, onAuthChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [featureConfig.resolved, refreshAuth]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        headers: await csrfHeaders(),
      });
    } catch {
      // Clear the local presentation state even if the server is unavailable.
    }
    for (const key of ["loggedIn", "userType", "token", "email", "username", "userId"]) localStorage.removeItem(key);
    setCsrfToken(null);
    setAuth({ status: "anonymous", user: null });
  }, []);

  const value = useMemo(() => ({ ...auth, refreshAuth, logout }), [auth, refreshAuth, logout]);
  return <AuthDisplayContext.Provider value={value}>{children}</AuthDisplayContext.Provider>;

  function hasAuthHint() {
    try {
      return localStorage.getItem("loggedIn") === "true" || Boolean(localStorage.getItem("token"));
    } catch {
      return false;
    }
  }
}

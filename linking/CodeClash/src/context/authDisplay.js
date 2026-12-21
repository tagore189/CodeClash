import { createContext, useContext } from "react";

export const AUTH_DISPLAY_EVENT = "codeclash:auth-display-change";

export const AuthDisplayContext = createContext(null);

export function notifyAuthDisplayChanged() {
  window.dispatchEvent(new Event(AUTH_DISPLAY_EVENT));
}

export function useAuthDisplay() {
  const context = useContext(AuthDisplayContext);
  if (!context) throw new Error("useAuthDisplay must be used within AuthDisplayProvider");
  return context;
}

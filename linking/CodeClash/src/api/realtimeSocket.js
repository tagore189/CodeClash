import { io } from "socket.io-client";
import { getFeatureConfig, loadFeatureConfig } from "../featureConfig.js";

export function buildSocketOptions(config = getFeatureConfig(), storage = globalThis.localStorage) {
  if (!config.resolved) return null;
  if (config.authenticationMode === "session-cookie") {
    return { auth: {}, withCredentials: true, reconnection: true };
  }
  if (config.authenticationMode === "legacy-bearer") {
    const token = storage?.getItem?.("token");
    return token
      ? { auth: { token }, withCredentials: true, reconnection: true }
      : null;
  }
  return null;
}

export async function createRealtimeSocket(options = {}) {
  let config = getFeatureConfig();
  if (!config.resolved) config = await loadFeatureConfig();
  if (!config.resolved || config.authenticationMode === null) return null;

  if (config.authenticationMode === "session-cookie") {
    try {
      const response = await fetch("/api/auth/me", {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) return null;
    } catch {
      return null;
    }
  }

  const socketOptions = buildSocketOptions(config);
  if (!socketOptions) return null;
  return io({
    ...socketOptions,
    reconnection: options.reconnection !== false,
  });
}

import React, { useSyncExternalStore } from "react";

let state = Object.freeze({
  resolved: false,
  productArenaEnabled: false,
  httpSessionAuthEnabled: false,
  authenticationMode: null,
  googleEnabled: false,
  githubEnabled: false,
  executablePreviewOrigin: null,
});
const listeners = new Set();

function emit(nextState) {
  state = Object.freeze(nextState);
  for (const listener of listeners) listener();
}

export function getFeatureConfig() {
  return state;
}

export function subscribeFeatureConfig(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFeatureConfig() {
  return useSyncExternalStore(subscribeFeatureConfig, getFeatureConfig, getFeatureConfig);
}

export async function loadFeatureConfig({ fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl("/api/config/features", {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error("Feature configuration unavailable");
    const payload = await response.json();
    emit({
      resolved: true,
      productArenaEnabled: payload?.data?.productArenaEnabled === true,
      httpSessionAuthEnabled: payload?.data?.httpSessionAuthEnabled === true,
      authenticationMode: payload?.data?.authenticationMode === "session-cookie"
        ? "session-cookie"
        : payload?.data?.authenticationMode === "legacy-bearer"
          ? "legacy-bearer"
          : null,
      googleEnabled: payload?.data?.googleEnabled === true,
      githubEnabled: payload?.data?.githubEnabled === true,
      executablePreviewOrigin: typeof payload?.data?.executablePreviewOrigin === "string"
        ? payload.data.executablePreviewOrigin
        : null,
    });
  } catch {
    emit({
      resolved: true,
      productArenaEnabled: false,
      httpSessionAuthEnabled: false,
      authenticationMode: null,
      googleEnabled: false,
      githubEnabled: false,
      executablePreviewOrigin: null,
    });
  }
  return state;
}

export function getProductArenaRouteState(config = state) {
  if (!config.resolved) return "loading";
  return config.productArenaEnabled ? "enabled" : "disabled";
}

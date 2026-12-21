import { legacyAuthHeaders } from "../api/apiConfig.js";

function defaultAuthHeaders() {
  try {
    return legacyAuthHeaders();
  } catch {
    return {};
  }
}

export async function fetchVerifiedIdentity({ fetchImpl = fetch, headers } = {}) {
  const response = await fetchImpl("/api/auth/me", {
    credentials: "include",
    headers: { Accept: "application/json", ...(headers ?? defaultAuthHeaders()) },
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Unable to verify current identity");
  const payload = await response.json();
  const user = payload?.user;
  if (!user || typeof user.role !== "string") throw new Error("Invalid current identity response");
  return user;
}

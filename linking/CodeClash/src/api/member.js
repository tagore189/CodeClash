import { legacyAuthHeaders } from "./apiConfig";
import { csrfHeaders } from "./csrf";

export async function member(path, body) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    credentials: "include",
    cache: "no-store",
    headers: legacyAuthHeaders(body ? { "Content-Type": "application/json", ...(await csrfHeaders()) } : {}),
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message || "Request failed. Refresh and try again.");
  return data;
}

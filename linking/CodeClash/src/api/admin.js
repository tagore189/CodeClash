import API_BASES, { legacyAuthHeaders } from "./apiConfig";
import { csrfHeaders } from "./csrf";

export async function adminRequest(path, post = false) {
  const response = await fetch(API_BASES.codeclash + "/admin/" + path, {
    method: post ? "POST" : "GET", credentials: "include", cache: "no-store",
    headers: legacyAuthHeaders(post ? await csrfHeaders() : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message || "Unable to complete this request. Check your access and retry.");
  return data;
}

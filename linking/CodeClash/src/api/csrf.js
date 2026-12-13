import API_BASES from "./apiConfig.js";

let csrfToken = null;

export async function getCsrfToken({ force = false } = {}) {
  if (csrfToken && !force) return csrfToken;
  const response = await fetch(`${API_BASES.codeclash}/auth/csrf`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Unable to initialize CSRF protection");
  const data = await response.json();
  csrfToken = typeof data.csrfToken === "string" ? data.csrfToken : null;
  return csrfToken;
}

export async function csrfHeaders() {
  return { "X-CSRF-Token": await getCsrfToken() };
}

export function setCsrfToken(token) {
  csrfToken = typeof token === "string" ? token : null;
}

export function csrfHeadersSync() {
  return csrfToken ? { "X-CSRF-Token": csrfToken } : {};
}

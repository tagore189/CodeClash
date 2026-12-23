let csrfToken = null;
let refreshAt = 0;
let pending = null;

export function setCsrfToken(token) {
  csrfToken = typeof token === "string" ? token : null;
  refreshAt = Date.now() + 60000;
  pending = null;
}

export async function getCsrfToken({ force = false } = {}) {
  if (!force && csrfToken && Date.now() < refreshAt) return csrfToken;
  if (pending) return pending;
  const request = fetch("/api/auth/csrf", { credentials: "include", cache: "no-store" })
    .then(async response => {
      if (!response.ok) throw new Error("Unable to initialize CSRF protection");
      const data = await response.json();
      if (pending === request) setCsrfToken(data.csrfToken);
      return csrfToken;
    }).finally(() => { if (pending === request) pending = null; });
  pending = request;
  return request;
}

export async function csrfHeaders() {
  return { "X-CSRF-Token": await getCsrfToken() };
}

export function csrfHeadersSync() {
  return csrfToken ? { "X-CSRF-Token": csrfToken } : {};
}

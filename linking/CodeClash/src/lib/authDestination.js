// This hint changes navigation only. HostAccess verifies the account with /auth/me.
export function hostQuery(search) {
  return new URLSearchParams(search).get("host") === "1" ? "?host=1" : "";
}

export function rememberOAuthDestination(provider, search) {
  try {
    sessionStorage.setItem("oauthHost", hostQuery(search) ? provider : "");
  } catch {
    // The server's role-based destination still works without browser storage.
  }
}

export function authDestination(redirect, hostIntent, provider) {
  let joining = false;
  try {
    if (provider) hostIntent = sessionStorage.getItem("oauthHost") === provider;
    sessionStorage.removeItem("oauthHost");
    joining = localStorage.getItem("postAuthRedirect") === "/prompt";
    localStorage.removeItem("postAuthRedirect");
    const connectUntil = Number(sessionStorage.getItem("githubProfile"));
    sessionStorage.removeItem("githubProfile");
    if (provider !== "GitHub" && connectUntil > Date.now()) return "/profile#github";
  } catch {
    // Only fixed application paths can be returned.
  }
  if (hostIntent) return "/host";
  return !joining && redirect === "/host" ? "/host" : "/prompt";
}

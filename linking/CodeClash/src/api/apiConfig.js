import axios from "axios";

export function legacyAuthHeaders(extra = {}) {
  const token = localStorage.getItem("token");
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

axios.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token && !config.headers?.Authorization) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const API_BASES = {
  unified: "/api",
  // Backward-compatible keys (all point to unified via Vite proxy)
  codeclash: "/api",
  participant: "/api",
  host: "/api",
  leader: "/api",
  compiler: "/api",
};

export default API_BASES;

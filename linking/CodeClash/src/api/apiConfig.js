// src/api/apiConfig.js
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

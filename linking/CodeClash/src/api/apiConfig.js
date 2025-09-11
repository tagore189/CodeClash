// src/api/apiConfig.js
const API_BASES = {
  codeclash: "http://localhost:5004",   // codeclash backend
  participant: "http://localhost:5003/api", // participant backend
  host: "http://localhost:3000",            // host backend base (no /api)
  leader: "http://localhost:5002/api",      // leaderboard backend
  compiler: "http://localhost:5005/api"     // compiler backend (if separate, adjust port)
};

export default API_BASES;

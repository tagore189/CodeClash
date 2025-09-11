// src/api/apiConfig.js
const API_BASES = {
  unified: "http://localhost:5000/api",
  // Backward-compatible keys (all point to unified)
  codeclash: "http://localhost:5000/api",
  participant: "http://localhost:5000/api",
  host: "http://localhost:5000/api",
  leader: "http://localhost:5000/api",
  compiler: "http://localhost:5000/api",
};

export default API_BASES;

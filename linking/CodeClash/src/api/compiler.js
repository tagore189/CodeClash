import axios from "axios";

const API_BASE = "http://localhost:5001/api";

// Submit code for a project
export const submitCode = (projectId, files) => {
  return axios.post(`${API_BASE}/submit`, {
    projectId,
    files, // array of { filename, content }
    level: "Easy",
  });
};

// Get current project
export const getCurrentProject = async () => {
  const res = await axios.get(`${API_BASE}/projects/current`);
  return res.data;
};

import axios from "axios";
import API_BASES from "./apiConfig";

export const submitCode = (projectId, files) => {
  return axios.post(`${API_BASES.compiler}/submit`, {
    projectId,
    files,
  });
};

export const getCurrentProject = async () => {
  const res = await axios.get(`${API_BASES.compiler}/projects/current`);
  return res.data;
};

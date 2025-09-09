import axios from "axios";

const COMPILER_API = "http://localhost:5001/api"; // compiler-backend

export const submitCode = async (files, userId, challengeId) => {
  return axios.post(`${COMPILER_API}/submit`, {
    files,
    user: userId,
    challengeId,
  });
};

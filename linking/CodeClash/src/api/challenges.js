// src/api/challenges.js
import axios from "axios";
import API_BASES from "./apiConfig";
import { csrfHeaders } from "./csrf";

axios.defaults.withCredentials = true;

// ✅ Fetch all challenges from Host backend
export const getChallenges = async (mine=false) => {
  const res = await axios.get(`${API_BASES.host}/challenges` + (mine===true ? "/mine" : ""));
  return res.data.data; // host-backend returns { success, count, data }
};

// ✅ Create a new challenge
export const addChallenge = async (challenge) => {
  const config = {
    headers: {
      ...(await csrfHeaders()),
      'Content-Type': challenge instanceof FormData ? 'multipart/form-data' : 'application/json'
    }
  };
  const res = await axios.post(`${API_BASES.host}/challenges`, challenge, config);
  return res.data.data;
};

// ✅ Get a single challenge by ID
export const getChallengeById = async (id) => {
  // Some servers don't expose /challenges/:id; fetch all and find locally
  const all = await getChallenges();
  return all?.find?.((c) => String(c._id || c.id) === String(id)) || null;
};

// ✅ Delete a challenge by ID
export const deleteChallenge = async (id) => {
  const res = await axios.delete(`${API_BASES.host}/challenges/${id}`, {
    headers: await csrfHeaders(),
  });
  return res.data.success === true;
};

// ✅ Update a challenge by ID
export const updateChallenge = async (id, updates) => {
  const res = await axios.put(`${API_BASES.host}/challenges/${id}`, updates, {
    headers: await csrfHeaders(),
  });
  return res.data.data;
};

// ✅ Bulk reassign deadlines (start this week, 2 weeks apart)
export const reassignDeadlines = async () => {
  const res = await axios.patch(`${API_BASES.host}/challenges/reassign-deadlines`, {}, {}, {
    headers: await csrfHeaders(),
  });
  return res.data.data;
};
export async function removeChallengeImage(id) {
  const response = await axios.delete(`${API_BASES.host}/challenges/${id}/image`, { headers: await csrfHeaders() });
  return response.data.data;
}

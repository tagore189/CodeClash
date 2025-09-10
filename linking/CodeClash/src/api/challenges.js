import axios from "axios";
import API_BASES from "./apiConfig";

// Get all challenges
export const getChallenges = async () => {
  const res = await axios.get(`${API_BASES.codeclash}/api/challenges`);
  return res.data.data; // return the array only
};

// Add new challenge
export const addChallenge = async (challenge) => {
  const res = await axios.post(`${API_BASES.codeclash}/api/challenges`, challenge);
  return res.data;
};

// Get single challenge
export const getChallengeById = async (id) => {
  const res = await axios.get(`${API_BASES.codeclash}/api/challenges/${id}`);
  return res.data;
};

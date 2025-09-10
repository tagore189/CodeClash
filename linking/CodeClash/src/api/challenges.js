import axios from "axios";
import API_BASES from "./apiConfig";

export const getChallenges = async () => {
  const res = await axios.get(`${API_BASES.codeclash}/challenges`);
  return res.data;
};

export const addChallenge = async (challenge) => {
  const res = await axios.post(`${API_BASES.codeclash}/challenges`, challenge);
  return res.data;
};

export const getChallengeById = async (id) => {
  const res = await axios.get(`${API_BASES.codeclash}/challenges/${id}`);
  return res.data;
};

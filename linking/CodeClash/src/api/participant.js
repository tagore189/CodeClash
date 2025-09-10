import axios from "axios";
import API_BASES from "./apiConfig";

export const getHealth = async () => {
  const res = await axios.get(`${API_BASES.participant}/health`);
  return res.data;
};

export const getParticipantChallenge = async (challengeId) => {
  const res = await axios.get(`${API_BASES.participant}/challenges/${challengeId}`);
  return res.data;
};

export const submitSubmission = async (submission) => {
  const res = await axios.post(`${API_BASES.participant}/submissions`, submission);
  return res.data;
};

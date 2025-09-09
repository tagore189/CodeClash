import axios from "axios";
import API_BASES from "./apiConfig";

export const getChallengesHost = async () => {
  const res = await axios.get(`${API_BASES.host}/challenges`);
  return res.data;
};

import axios from "axios";
import API_BASES from "./apiConfig";

export const getHealth = async () => {
  const res = await axios.get(`${API_BASES.participant}/health`);
  return res.data;
};

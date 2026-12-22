import { csrfHeaders } from "./csrf";
import axios from "axios";
import API_BASES from "./apiConfig";

// Contact form
export const sendContact = async (formData) => {
  return axios.post(`${API_BASES.participant}/contact`, formData, { headers: await csrfHeaders() });
};

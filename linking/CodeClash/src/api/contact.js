import axios from "axios";

const PARTICIPANT_API = "http://localhost:5003/api"; // participant-backend

export const sendContact = async (formData) => {
  return axios.post(`${PARTICIPANT_API}/contact`, formData);
};

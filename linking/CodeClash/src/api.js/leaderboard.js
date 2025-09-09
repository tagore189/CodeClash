import axios from "axios";

const LEADERBOARD_API = "http://localhost:5002/api"; // Leaderbackend
export async function getLeaderboard() {
  const res = await fetch("http://localhost:5000/api/leaderboard");
  const data = await res.json();
  return data;
}

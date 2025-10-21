import React from "react";
import { Routes, Route } from "react-router-dom";

// Components
import Home from "./components/Home";
import Login from "./components/Login";
import Signup from "./components/Signup";
import Host from "./components/Host";
import PromptPage from "./components/PromptPage";
import Compiler from "./components/Compiler";
import Leaderboard from "./components/Leaderboard";
import ContactPage from "./components/ContactUs";
import TermsAndConditions from "./components/TermsAndConditions";
import AboutPage from "./components/AboutUs";
import ProfilePage from "./components/ProfileSettings";
import LeaderboardHost from "./components/LeaderboardHost";
import Monitor from "./components/Monitor";
import GoogleCallback from "./components/GoogleCallback";
import GitHubCallback from "./components/GitHubCallback";
 

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/auth/callback" element={<GoogleCallback />} />
      <Route path="/auth/github/callback" element={<GitHubCallback />} />
      <Route path="/host" element={<Host />} />
      <Route path="/prompt" element={<PromptPage />} />
      <Route path="/compiler/:challengeId" element={<Compiler />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/leaderboard/host" element={<LeaderboardHost />} />
      <Route path="/leaderboard/:level" element={<LeaderboardHost />} />
      <Route path="/monitor/:challengeId" element={<Monitor />} />
      <Route path="/monitor" element={<Monitor />} /> {/* Show all submissions if no ID */} 
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/terms" element={<TermsAndConditions />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/profile" element={<ProfilePage />} />
    </Routes>
  );
}

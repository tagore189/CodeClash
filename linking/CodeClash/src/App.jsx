import React from "react";
import { Routes, Route, BrowserRouter } from "react-router-dom";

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

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/host" element={<Host />} />
        <Route path="/prompt" element={<PromptPage />} />
        <Route path="/compiler" element={<Compiler />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/leaderboard/:level" element={<LeaderboardHost />} />
        <Route path="/monitor" element={<Monitor />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/terms" element={<TermsAndConditions />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Routes>
    </BrowserRouter>
  );
}

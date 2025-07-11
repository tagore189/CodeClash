import React from "react";
import { Routes, Route } from "react-router-dom";

import Home from "./components/Home";
import Login from "./components/Login";
import Signup from "./components/Signup";
import Host from "./components/Host";
import PromptPage from "./components/PromptPage";
import Compiler from "./components/Compiler"; // ✅ NEW

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/prompt" element={<PromptPage />} />
      <Route path="/host" element={<Host />} />
      <Route path="/compiler" element={<Compiler />} /> {/* ✅ NEW */}
      <Route path="*" element={<div>404 Not Found</div>} />
    </Routes>
  );
}

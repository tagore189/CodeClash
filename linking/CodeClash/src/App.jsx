import React from 'react';
import { Routes, Route } from 'react-router-dom';

import Home from './components/Home';
import Login from './components/Login';
import Signup from './components/Signup';
import PromptPage from './components/PromptPage';
import Host from './components/Host';
import Compiler from './components/Compiler';
import Leaderboard from './components/Leaderboard';
import AboutUs from './components/AboutUs';
import ContactUs from './components/ContactUs';
import TermsAndConditions from './components/TermsAndConditions'; // ✅ You missed this line

const App = () => {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/prompt" element={<PromptPage />} />
      <Route path="/host" element={<Host />} />
      <Route path="/compiler" element={<Compiler />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/about" element={<AboutUs />} />
      <Route path="/contact" element={<ContactUs />} />
      <Route path="/terms" element={<TermsAndConditions />} /> {/* ✅ Now it will work */}
    </Routes>
  );
};

export default App;

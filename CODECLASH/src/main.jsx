import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import App from "./App.jsx";
import Login from "./Login.jsx";
import Signup from "./Signup.jsx";
import ParticipantPage from "./ParticipantPage.jsx";
import HostPage from "./HostPage.jsx";
import Compile from "./Compile.jsx";
import ProfilePage from "./Profile.jsx";
import ContactPage from "./Contact.jsx";
import Terms from "./Terms.jsx";
import "./CodeClash.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
<Routes>
  <Route path="/*" element={<App />} />
  <Route path="/login" element={<Login />} />
  <Route path="/signup" element={<Signup />} />
  <Route path="/participant" element={<ParticipantPage />} />
  <Route path="/host" element={<HostPage />} />
  <Route path="/compile" element={<Compile />} />
  <Route path="/profile" element={<ProfilePage />} />
  <Route path="/contact" element={<ContactPage />} />
  <Route path="/terms" element={<Terms />} />
</Routes>

    </BrowserRouter>
  </React.StrictMode>
);

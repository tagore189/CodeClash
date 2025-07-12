// src/components/Shared/Header.jsx
import React from "react";
import { useNavigate } from "react-router-dom";
import logo from "/logo.jpg";
import "../Header.css";
import profileIcon from "../assets/i.png";

export default function Header() {
  const navigate = useNavigate();

  return (
    <header className="header">
      <div className="logo-section" onClick={() => navigate("/prompt")} style={{ cursor: "pointer" }}>
        <img src={logo} alt="Logo" className="logo" />
        <h1 className="logo-text">CODECLASH</h1>
      </div>
      
      <div className="header-icons">
        <img
          src={profileIcon}
          alt="Profile"
          className="profile-icon"
          onClick={() => navigate("/profile-settings")}
          style={{ cursor: "pointer" }}
        />
      </div>
    </header>
  );
}

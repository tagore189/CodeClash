// src/components/Shared/Header.jsx
import React from "react";
import logo from "/logo.jpg";
import "../Header.css";
import profileIcon from "../assets/i.png"; 

export default function Header() {
  return (
    <header className="header">
      <div className="logo-section">
        <img src={logo} alt="Logo" className="logo" />
        <h1 className="logo-text">CODECLASH</h1>
      </div>
      <div className="header-icons">    
<img src={profileIcon} alt="Profile" className="profile-icon" />  </div>

    </header>
  );
}
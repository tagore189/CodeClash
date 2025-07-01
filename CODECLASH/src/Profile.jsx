import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Profile.css";

const MAX_BIO_LENGTH = 2000;

export default function ProfilePage() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    username: "",
    bio: "",
    email: "",
    password: "",
    privateAccount: true,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "bio" && value.length > MAX_BIO_LENGTH) return;

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const { username, bio, email, password } = formData;

    if (!username.trim() || !bio.trim() || !email.trim() || !password.trim()) {
      alert("Please fill out all fields before saving.");
      return;
    }

    console.log("✅ Profile saved:", formData);
    alert("Your profile settings have been saved successfully!");
  };

  return (
    <div className="profile-container">
      <header className="header">
        <div className="logo-section">
          <img src="logo.jpg" alt="CodeClash Logo" className="logo-img" />
          <h1>CODECLASH</h1>
        </div>

        <div className="icons">
          <i className="bell">🔔</i>
          <i className="user" onClick={() => navigate("/profile")}>👤</i>
          <i className="menu">☰</i>
        </div>
      </header>

      <main className="profile-settings">
        <h2>Profile Settings</h2>
        <div className="profile-content">
          
          <div className="profile-picture">
            <div className="avatar">👤</div>
            <div className="bio-length">
              <progress value={formData.bio.length} max={MAX_BIO_LENGTH}></progress>
              <span>{formData.bio.length}/{MAX_BIO_LENGTH}</span>
            </div>
          </div>

          <form className="profile-form" onSubmit={handleSubmit}>
            <label>Username:</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              placeholder="Enter username"
            />

            <label>Bio:</label>
            <input
              type="text"
              name="bio"
              value={formData.bio}
              onChange={handleChange}
              placeholder="Enter bio"
            />

            <label>Email Address:</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="Enter email"
            />

            <label>Password:</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter password"
            />

            <label>Private Account:</label>
            <label className="switch">
              <input
                type="checkbox"
                name="privateAccount"
                checked={formData.privateAccount}
                onChange={handleChange}
              />
              <span className="slider round"></span>
            </label>

            <button type="submit" className="save-btn">Save Changes</button>
          </form>
        </div>
      </main>

    <footer className="footer">
      <span className="footer-link" onClick={() => navigate("/contact")}>Contact Us</span>
      <span className="footer-link" onClick={() => navigate("/about")}>About Us</span>
      <span className="footer-link" onClick={() => navigate("/terms")}>Terms and Conditions</span>
      <span>@codeclash_coding</span>
    </footer>
    </div>
  );
}
import React, { useState } from "react";
import "./profile.css"; // Ensure your CSS styles are correctly scoped

const MAX_BIO_LENGTH = 2000;

const ProfilePage = () => {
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
    <div>
      <header className="header">
        <div className="logo-section">
          <img src="codeclash logo.png" alt="CodeClash Logo" className="logo-img" />
          <h1>CODECLASH</h1>
        </div>

        <nav className="icons">
          <span className="icon">
            {/* Notification Icon */}
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"
              viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className="lucide lucide-bell">
              <path d="M10.268 21a2 2 0 0 0 3.464 0" />
              <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
            </svg>
          </span>

          <span className="icon">
            {/* User Edit Icon */}
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"
              viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className="lucide lucide-user-round-pen">
              <path d="M2 21a8 8 0 0 1 10.821-7.487" />
              <path d="M21.378 16.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />
              <circle cx="10" cy="8" r="5" />
            </svg>
          </span>

          <span className="icon">
            {/* Settings Icon */}
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"
              viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className="lucide lucide-sliders-horizontal">
              <line x1="21" x2="14" y1="4" y2="4" />
              <line x1="10" x2="3" y1="4" y2="4" />
              <line x1="21" x2="12" y1="12" y2="12" />
              <line x1="8" x2="3" y1="12" y2="12" />
              <line x1="21" x2="16" y1="20" y2="20" />
              <line x1="12" x2="3" y1="20" y2="20" />
              <line x1="14" x2="14" y1="2" y2="6" />
              <line x1="8" x2="8" y1="10" y2="14" />
              <line x1="16" x2="16" y1="18" y2="22" />
            </svg>
          </span>
        </nav>
      </header>

      <main className="profile-settings">
        <h2>Profile Settings</h2>
        <div className="profile-container">
          {/* Profile Picture Section */}
          <div className="profile-picture">
            <div className="avatar"></div>
            <div className="bio-length">
              <progress value={formData.bio.length} max={MAX_BIO_LENGTH}></progress>
              <span>{formData.bio.length}/{MAX_BIO_LENGTH}</span>
            </div>
          </div>

          {/* Profile Form */}
          <form onSubmit={handleSubmit}>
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

            <button type="submit" className="save-btn">Save changes</button>
          </form>
        </div>
      </main>

      <footer className="footer">
        <a href="#">Contact Us</a>
        <a href="#">About us</a>
        <a href="#">Terms and conditions</a>
        <span>@codeclash_coding</span>
      </footer>
    </div>
  );
};

export default ProfilePage;

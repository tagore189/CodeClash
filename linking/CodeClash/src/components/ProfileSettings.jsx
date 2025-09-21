import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/ProfileSettings.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import API_BASES from "../api/apiConfig";

const MAX_BIO_LENGTH = 2000;

export default function ProfilePage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [formData, setFormData] = useState({
    username: "",
    bio: "",
    email: "",
    password: "",
    privateAccount: true,
  });

  // Load existing profile data on component mount
  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setErrorMsg("Please log in to view your profile");
        return;
      }

      const response = await fetch(`${API_BASES.codeclash}/profile/me`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const profileData = await response.json();
        setFormData({
          username: profileData.username || "",
          bio: profileData.bio || "",
          email: profileData.email || "",
          password: "", // Don't load password
          privateAccount: profileData.privateAccount || false,
        });
      } else if (response.status === 404) {
        // Profile doesn't exist yet, keep form empty
        console.log("No existing profile found, starting fresh");
      } else {
        setErrorMsg("Failed to load profile data");
      }
    } catch (error) {
      console.error("Error loading profile:", error);
      setErrorMsg("Error loading profile data");
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "bio" && value.length > MAX_BIO_LENGTH) return;

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!formData.username.trim() || !formData.bio.trim() || !formData.email.trim() || !formData.password.trim()) {
      setErrorMsg("Please fill out all fields before saving.");
      return;
    }

    setLoading(true);

    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setErrorMsg("Please log in to save your profile");
        setLoading(false);
        return;
      }

      // Prepare data for backend (remove password from profile data)
      const profileData = {
        username: formData.username,
        bio: formData.bio,
        privateAccount: formData.privateAccount
      };

      const response = await fetch(`${API_BASES.codeclash}/profile`, {
        method: "POST",
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(profileData)
      });

      if (response.ok) {
        const savedProfile = await response.json();
        console.log("✅ Profile saved successfully:", savedProfile);
        alert("Your profile has been saved successfully!");
      } else {
        const errorData = await response.json();
        setErrorMsg(errorData.error || "Failed to save profile");
      }
    } catch (error) {
      console.error("Error saving profile:", error);
      setErrorMsg("Error saving profile. Please try again.");
    }

    setLoading(false);
  };

  return (
    <div className="profile-page">
      <Header />

      <main className="profile-settings">
        <h2>Profile Settings</h2>
        <div className="profile-content">
          <div className="profile-picture">
            <div className="avatar">
              👤
              <span className="avatar-text">Upload</span>
            </div>
            <div className="bio-length">
              <progress value={formData.bio.length} max={MAX_BIO_LENGTH}></progress>
              <span>{formData.bio.length}/{MAX_BIO_LENGTH}</span>
            </div>
          </div>

          {errorMsg && (
            <div style={{ color: "red", fontSize: "14px", margin: "10px 0", textAlign: "center" }}>
              {errorMsg}
            </div>
          )}

          <form className="profile-form" onSubmit={handleSubmit}>
            <h4 className="form-section-title">Account Information</h4>

            <label>Username</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              placeholder="Enter username"
            />

            <label>Bio</label>
            <input
              type="text"
              name="bio"
              value={formData.bio}
              onChange={handleChange}
              placeholder="Enter bio"
            />

            <label>Email Address</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="Enter email"
            />

            <label>Password</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter password"
            />

            <div className="switch-wrapper">
              <label>Private Account</label>
              <label className="switch">
                <input
                  type="checkbox"
                  name="privateAccount"
                  checked={formData.privateAccount}
                  onChange={handleChange}
                />
                <span className="slider round"></span>
              </label>
            </div>

            <button type="submit" className="save-btn" disabled={loading}>
              {loading ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}

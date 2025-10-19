import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/ProfileSettings.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";
import API_BASES from "../api/apiConfig";

// Profile settings simplified to username + read-only email

export default function ProfilePage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [uploadError, setUploadError] = useState("");

  const [formData, setFormData] = useState({
    username: "",
    email: "",
    imageDataUrl: "",
  });

  const getLoggedInEmail = () => {
    const stored = localStorage.getItem("email");
    if (stored) return stored;
    const token = localStorage.getItem("token");
    if (!token) return "";
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      return payload.email || payload.user?.email || "";
    } catch {
      return "";
    }
  };

  const keyFor = (base, email) => `${base}:${email || ""}`;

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
        const currentEmail = getLoggedInEmail() || profileData.email || "";
        setFormData({
          username: localStorage.getItem(keyFor("username", currentEmail)) || profileData.username || localStorage.getItem("username") || "",
          email: currentEmail,
          imageDataUrl: profileData.avatar || localStorage.getItem(keyFor("profileImage", currentEmail)) || "",
        });
      } else if (response.status === 404) {
        // Profile doesn't exist yet, keep form empty
        const currentEmail = getLoggedInEmail() || "";
        setFormData({
          username: localStorage.getItem(keyFor("username", currentEmail)) || localStorage.getItem("username") || "",
          email: currentEmail,
          imageDataUrl: localStorage.getItem(keyFor("profileImage", currentEmail)) || "",
        });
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
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadLoading(true);
    setUploadError("");

    const formDataUpload = new FormData();
    formDataUpload.append('profilePic', file);

    const token = localStorage.getItem("token");
    if (!token) {
      setUploadError("Please log in to upload images");
      setUploadLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASES.codeclash}/profile/upload-profile-pic`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formDataUpload
      });

      if (response.ok) {
        const result = await response.json();
        setFormData(prev => ({ ...prev, imageDataUrl: result.avatar }));
        // Update localStorage for immediate reflection
        const currentEmail = getLoggedInEmail();
        localStorage.setItem(keyFor("profileImage", currentEmail), result.avatar);
      } else {
        const errorData = await response.json();
        setUploadError(errorData.error || "Failed to upload image");
      }
    } catch (error) {
      console.error("Error uploading image:", error);
      setUploadError("Error uploading image. Please try again.");
    }

    setUploadLoading(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!formData.username.trim()) {
      setErrorMsg("Please enter a username before saving.");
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

      // Prepare data for backend (send only fields we allow to change)
      const profileData = {
        username: formData.username,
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
        // Persist username locally scoped to email and also generic fallback
        const currentEmail = getLoggedInEmail();
        if (formData.username) {
          localStorage.setItem(keyFor("username", currentEmail), formData.username);
          localStorage.setItem("username", formData.username);
        }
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
            <div className="avatar" style={{ position: 'relative', overflow: 'hidden' }}>
              {formData.imageDataUrl ? (
                <img src={formData.imageDataUrl} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <>
                  <span role="img" aria-label="avatar">👤</span>
                  <span className="avatar-text">Upload</span>
                </>
              )}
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

            <label>Email Address</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              disabled
              readOnly
              placeholder="Email from your account"
            />

            <label>Profile Image</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <input type="file" accept="image/*" onChange={handleImageUpload} disabled={uploadLoading} />
              {uploadLoading && <span>Uploading...</span>}
              {uploadError && <span style={{ color: 'red' }}>{uploadError}</span>}
              {formData.imageDataUrl && (
                <img src={formData.imageDataUrl} alt="Profile Preview" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', border: '1px solid #32465e' }} />
              )}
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

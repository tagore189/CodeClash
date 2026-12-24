import { useLocation } from "react-router-dom";
import AccountSessions from "./AccountSessions";
import { useFeatureConfig } from "../featureConfig";
import React, { useCallback, useEffect, useState } from "react";
import { useAuthDisplay } from "../context/authDisplay";
import "../styles/ProfileSettings.css";
import API_BASES, { legacyAuthHeaders } from "../api/apiConfig";
import { csrfHeaders } from "../api/csrf";
import { notifyAuthDisplayChanged } from "../context/authDisplay";
import { deleteProfileAvatar } from "../lib/profile";
import {
  Avatar,
  Button,
  Dialog,
  Input,
  Label,
  Select,
  Alert,
  Card,
  ThemePicker,
} from "./ui/components";

function getLoggedInEmail() {
  try {
    const stored = localStorage.getItem("email");
    return stored || "";
  } catch {
    return "";
  }
}

function keyFor(base, email) {
  return `${base}:${email || ""}`;
}

export default function ProfilePage() {
  const {hash}=useLocation();
  useEffect(()=>{ if(hash) document.getElementById(hash.slice(1))?.scrollIntoView(); },[hash]);
  const { status, user } = useAuthDisplay();
  const { githubEnabled, httpSessionAuthEnabled } = useFeatureConfig();
  const [connecting, setConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState("");

  useEffect(() => {
    if (githubEnabled && status === "authenticated" && window.location.hash === "#github") {
      document.getElementById("github")?.scrollIntoView({ block: "center" });
    }
  }, [githubEnabled, status]);

  async function connectGitHub() {
    setConnecting(true);
    setConnectionError("");
    try {
      const response = await fetch(API_BASES.codeclash + "/auth/github/link", {
        method: "POST", credentials: "include", body: "{}",
        headers: legacyAuthHeaders({ "Content-Type": "application/json", ...(await csrfHeaders()) }),
      });
      const data = await response.json();
      if (!response.ok) {
        setConnectionError(data.message || "Unable to connect GitHub.");
        setConnecting(false);
        return;
      }
      const url = new URL(data.authUrl);
      if (url.origin !== "https://github.com") throw new Error();
      window.location.assign(url.href);
    } catch {
      setConnectionError("Unable to connect GitHub. Please try again.");
      setConnecting(false);
    }
  }

  const [loading, setLoading] = useState(false);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [removeSuccess, setRemoveSuccess] = useState("");

  const [formData, setFormData] = useState({
    username: "",
    email: "",
    imageDataUrl: "",
  });

  const loadProfile = useCallback(async () => {
    setErrorMsg("");
    try {
      const response = await fetch(`${API_BASES.codeclash}/profile/me`, {
        credentials: "include",
        headers: legacyAuthHeaders(),
      });

      if (response.ok) {
        const profileData = await response.json();
        const currentEmail = getLoggedInEmail() || profileData.email || "";
        setFormData({
          username:
            localStorage.getItem(keyFor("username", currentEmail)) ||
            profileData.username ||
            localStorage.getItem("username") ||
            "",
          email: currentEmail,
          imageDataUrl:
            profileData.avatar ||
            localStorage.getItem(keyFor("profileImage", currentEmail)) ||
            "",
        });
      } else if (response.status === 404) {
        const currentEmail = getLoggedInEmail() || "";
        setFormData({
          username:
            localStorage.getItem(keyFor("username", currentEmail)) ||
            localStorage.getItem("username") ||
            "",
          email: currentEmail,
          imageDataUrl: localStorage.getItem(keyFor("profileImage", currentEmail)) || "",
        });
      } else {
        setErrorMsg("Failed to load profile data");
      }
    } catch {
      setErrorMsg("Error loading profile data");
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    event.target.value = "";
    setUploadLoading(true);
    setUploadError("");
    setUploadSuccess("");

    const formDataUpload = new FormData();
    formDataUpload.append("profilePic", file);

    try {
      const response = await fetch(`${API_BASES.codeclash}/profile/upload-profile-pic`, {
        method: "POST",
        headers: { ...(await csrfHeaders()), ...legacyAuthHeaders() },
        credentials: "include",
        body: formDataUpload,
      });

      if (response.ok) {
        const result = await response.json();
        setFormData((prev) => ({ ...prev, imageDataUrl: result.avatar }));
        const currentEmail = getLoggedInEmail();
        localStorage.setItem(keyFor("profileImage", currentEmail), result.avatar);
        notifyAuthDisplayChanged();
        setUploadSuccess("Avatar uploaded successfully.");
      } else {
        const errorData = await response.json();
        setUploadError(errorData.error || "Failed to upload image");
      }
    } catch {
      setUploadError("Error uploading image. Please try again.");
    }

    setUploadLoading(false);
  };

  const handleRemoveAvatar = async () => {
    setRemoveError("");
    setRemoveSuccess("");
    setDeleting(true);
    try {
      await deleteProfileAvatar();
      setFormData((prev) => ({ ...prev, imageDataUrl: "" }));
      const currentEmail = getLoggedInEmail();
      localStorage.removeItem(keyFor("profileImage", currentEmail));
      notifyAuthDisplayChanged();
      setRemoveConfirmOpen(false);
      setRemoveSuccess("Avatar removed successfully.");
      await loadProfile();
    } catch (error) {
      setRemoveError(error.message || "Error removing avatar. Please try again.");
    }

    setDeleting(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (!formData.username.trim()) {
      setErrorMsg("Please enter a username before saving.");
      return;
    }

    setLoading(true);

    try {
      const profileData = { username: formData.username };

      const response = await fetch(`${API_BASES.codeclash}/profile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await csrfHeaders()),
          ...legacyAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify(profileData),
      });

      if (response.ok) {
        const currentEmail = getLoggedInEmail();
        if (formData.username) {
          localStorage.setItem(keyFor("username", currentEmail), formData.username);
          localStorage.setItem("username", formData.username);
          notifyAuthDisplayChanged();
        }
        setSuccessMsg("Your profile has been saved successfully!");
      } else {
        const errorData = await response.json();
        setErrorMsg(errorData.error || "Failed to save profile");
      }
    } catch {
      setErrorMsg("Error saving profile. Please try again.");
    }

    setLoading(false);
  };

  const avatarUrl =
    formData.imageDataUrl ||
    (user?.profile?.avatar) ||
    undefined;
  const displayName = user?.username || formData.username || "User";

  return (
    <div className="profile-page">
      <main className="profile-settings">
        <header className="profile-header">
          <h1>Profile Settings</h1>
          <p className="profile-lead">Manage your account information, avatar and preferences.</p>
        </header>

        {errorMsg && <Alert tone="error" role="alert">{errorMsg}</Alert>}
        {uploadError && <Alert tone="error" role="alert">{uploadError}</Alert>}
        {successMsg && <Alert tone="success">{successMsg}</Alert>}
        {uploadSuccess && <Alert tone="success">{uploadSuccess}</Alert>}
        {removeError && <Alert tone="error" role="alert">{removeError}</Alert>}
        {removeSuccess && <Alert tone="success">{removeSuccess}</Alert>}

        <div className="profile-content">
          <section className="profile-card card-section">
            <div className="profile-avatar">
              <div className="avatar-wrapper">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Profile" className="profile-avatar-img" />
                ) : (
                  <Avatar name={displayName} className="profile-avatar-fallback" />
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => document.getElementById("profile-avatar-input")?.click()}
                  disabled={uploadLoading}
                >
                  Change photo
                </Button>
                <input
                  id="profile-avatar-input"
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleImageUpload}
                  disabled={uploadLoading}
                  hidden
                />
                {uploadLoading && <span className="cc-uploading">Uploading...</span>}
                {avatarUrl && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setRemoveConfirmOpen(true)}
                    disabled={deleting || uploadLoading}
                  >
                    Remove avatar
                  </Button>
                )}
                {deleting && <span className="cc-uploading">Removing...</span>}
              </div>
              {removeError && <span className="cc-upload-error" role="alert">{removeError}</span>}
            </div>

            {removeConfirmOpen && (
              <Dialog
                open={removeConfirmOpen}
                title="Remove avatar"
                onClose={() => setRemoveConfirmOpen(false)}
              >
                <p>
                  Removing your avatar cannot be undone. The image will be deleted from storage and
                  your profile will fall back to the default avatar.
                </p>
                <div className="cc-dialog-actions">
                  <Button variant="secondary" onClick={() => setRemoveConfirmOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    onClick={handleRemoveAvatar}
                    disabled={deleting}
                  >
                    {deleting ? "Removing..." : "Remove avatar"}
                  </Button>
                </div>
              </Dialog>
            )}

            <form className="profile-form" onSubmit={handleSubmit}>
              <h2 className="form-section-title">Account information</h2>

              <div className="form-field">
                <Label htmlFor="profile-username">Username</Label>
                <Input
                  id="profile-username"
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  placeholder="Enter username"
                  disabled={loading}
                  aria-invalid={!!errorMsg && !formData.username.trim()}
                  aria-describedby="username-error"
                />
                {errorMsg && !formData.username.trim() && (
                  <span id="username-error" className="field-error" role="alert">
                    Please enter a username before saving.
                  </span>
                )}
              </div>

              <div className="form-field">
                <Label htmlFor="profile-email">Email address</Label>
                <Input
                  id="profile-email"
                  type="email"
                  name="email"
                  value={formData.email}
                  disabled
                  readOnly
                  placeholder="Email from your account"
                />
                <span className="field-hint">Email cannot be changed from this page.</span>
              </div>

              <Button type="submit" variant="primary" className="save-btn" disabled={loading}>
                {loading ? "Saving..." : "Save changes"}
              </Button>
            </form>
          </section>

          {httpSessionAuthEnabled && status === "authenticated" && <AccountSessions />}
          {githubEnabled && status === "authenticated" && (
            <section id="github" className="profile-card card-section">
              <h2 className="form-section-title">GitHub sign-in</h2>
              {user?.githubLinked ? <p role="status">GitHub connected</p> : (
                <>
                  <p>Use GitHub to sign in to this account. Your CodeClash email must be verified on GitHub.</p>
                  <Button type="button" onClick={connectGitHub} disabled={connecting}>
                    {connecting ? "Connecting..." : "Connect GitHub"}
                  </Button>
                  {connectionError && <p role="alert">{connectionError}</p>}
                </>
              )}
            </section>
          )}

          <section className="profile-card card-section">
            <h2 className="form-section-title">Preferences</h2>
            <ThemePicker />
          </section>
        </div>

        <footer className="profile-footer">
          <p className="cc-identity">
            {status === "authenticated" ? `Signed in as ${user?.username || displayName}` : "Not signed in"}
          </p>
        </footer>
      </main>
    </div>
  );
}

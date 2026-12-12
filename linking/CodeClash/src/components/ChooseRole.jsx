import React from "react";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";

export default function ChooseRole() {
  const handleChoose = (role) => {
    try {
      localStorage.setItem("userType", role); // 'host' | 'participant'
    } catch {
      // Storage can be unavailable in privacy-restricted browsers.
    }
    window.location.href = "/signup";
  };

  return (
    <div className="prompt-page">
      <div className="page-wrapper">
        <Header />
        <div className="container" style={{ maxWidth: 800, marginTop: 40 }}>
          <h2 className="live-heading">Choose how you want to join</h2>
          <p style={{ color: "#94a3b8", marginBottom: 24 }}>
            Select a role to continue. You can change it later by logging out and signing in again.
          </p>
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
            <div className="card" style={{ flex: 1, minWidth: 260 }}>
              <div className="card-header">
                <h3><strong>Join as Participant</strong></h3>
              </div>
              <div className="card-content">
                <p>Compete in live coding challenges using HTML, CSS, and JavaScript.</p>
                <div className="level-right">
                  <button className="start-btn" onClick={() => handleChoose("participant")}>
                    Continue →
                  </button>
                </div>
              </div>
            </div>

            <div className="card" style={{ flex: 1, minWidth: 260 }}>
              <div className="card-header">
                <h3><strong>Join as Host</strong></h3>
              </div>
              <div className="card-content">
                <p>Create and manage challenges, and review participant submissions.</p>
                <div className="level-right">
                  <button className="start-btn" onClick={() => handleChoose("host")}>
                    Continue →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <Footer />
      </div>
    </div>
  );
}

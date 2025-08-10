import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom"; // ✅ Added for navigation
import "../styles/Host.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";

const Timer = ({ endTime }) => {
  const [timeLeft, setTimeLeft] = useState(calculateTime());

  function calculateTime() {
    const diff = Math.max(0, endTime - Date.now());
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return `${h.toString().padStart(2, "0")}h:${m
      .toString()
      .padStart(2, "0")}m:${s.toString().padStart(2, "0")}s`;
  }

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft(calculateTime());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return <div className="timer-pill">Ends in {timeLeft}</div>;
};

const Host = () => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [time, setTime] = useState(30);
  const [challenges, setChallenges] = useState([
    {
      title: "Build a color vault",
      description: "Basic UI-focused challenge.",
      end: Date.now() + 56 * 60 * 1000,
    },
  ]);

  const navigate = useNavigate(); // ✅ Added here

  const startCompetition = () => {
    if (!title.trim()) return;
    const end = Date.now() + time * 60 * 1000;
    setChallenges([...challenges, { title, description, end }]);
    setTitle("");
    setDescription("");
    alert("✅ Competition has been created!");
  };

  return (
    <>
      <Header />
      <div className="host-dashboard">
        <div className="dashboard-container">
          <h4 className="sub-heading">Host Dashboard</h4>
          <h2 className="section-title">Create New Challenge</h2>

          <div className="card">
            <div className="form-group">
              <label>Title:</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Build a responsive navbar"
              />
              <label>Description:</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add more context for the participants"
              />
              <label>
                Time:
                <select
                  value={time}
                  className="time"
                  onChange={(e) => setTime(Number(e.target.value))}
                >
                  <option value={30}>60 mins</option>
                  <option value={60}>24 hour</option>
                  <option value={90}>48 hours</option>
                  <option value={120}>72 hours</option>
                </select>
              </label>
              <button className="start-btn" onClick={startCompetition}>
                🚀 Start Competition
              </button>
            </div>
          </div>

          <h3 className="section-subheading">My Challenges</h3>
          <ul className="challenge-list">
            {challenges.map((c, index) => (
              <li key={index} className="challenge-item">
                <div className="challenge-left">
                  <strong>{index + 1}. {c.title}</strong>
                  <p>{c.description}</p>
                </div>
                <div className="challenge-right">
                  <Timer endTime={c.end} />
                  <button
                    className="monitor-btn"
                    onClick={() => navigate("/monitor")} // ✅ Navigation here
                  >
                    Monitor Submissions
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default Host;

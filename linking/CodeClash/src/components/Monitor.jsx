import { useState } from "react";
import { Eye, Pencil, Users, Award, RefreshCcw, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import "../styles/Monitor.css";
import Header from "../Shared/Header";
import Footer from "../Shared/Footer";

const initialSubmissions = [
  { id: 1, name: "situationok", submittedAt: "12:03 PM", level: "Beginner", score: 85 },
  { id: 2, name: "Bobbyisland", submittedAt: "12:07 PM", level: "Intermediate", score: 70 },
  { id: 3, name: "Charlieputhreal", submittedAt: "Not submitted", level: "Advanced", score: null },
  { id: 4, name: "Dianathenextqueen", submittedAt: "12:01 PM", level: "Beginner", score: 92 },
  { id: 5, name: "Ethanifykyk", submittedAt: "12:10 PM", level: "Intermediate", score: 60 },
  { id: 6, name: "justinbieber", submittedAt: "Not submitted", level: "Advanced", score: null },
  { id: 7, name: "CodeMaster23", submittedAt: "12:15 PM", level: "Beginner", score: 78 },
  { id: 8, name: "HackQueen", submittedAt: "12:20 PM", level: "Intermediate", score: 88 },
  { id: 9, name: "DebuggerGuy", submittedAt: "Not submitted", level: "Advanced", score: null },
  { id: 10, name: "FrontendGuru", submittedAt: "12:30 PM", level: "Beginner", score: 95 },
  { id: 11, name: "APIWizard", submittedAt: "12:35 PM", level: "Intermediate", score: 82 },
  { id: 12, name: "BigOAnalyst", submittedAt: "12:40 PM", level: "Advanced", score: 77 },
];

export default function Monitor() {
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("All Levels");
  const [editingId, setEditingId] = useState(null);
  const [editScore, setEditScore] = useState("");

  const navigate = useNavigate();

  const totalUsers = submissions.length;
  const completed = submissions.filter((u) => u.score !== null).length;
  const avgScore = (
    submissions.reduce((acc, u) => acc + (u.score || 0), 0) / completed || 0
  ).toFixed(1);

  const handleStartEditing = (userId, currentScore) => {
    setEditingId(userId);
    setEditScore(currentScore || 0);
  };

  const handleSaveScore = (userId) => {
    setSubmissions((prev) =>
      prev.map((u) =>
        u.id === userId ? { ...u, score: parseInt(editScore) } : u
      )
    );
    setEditingId(null);
  };

  const filteredSubmissions = submissions.filter((u) => {
    const matchesName = u.name.toLowerCase().includes(search.toLowerCase());
    const matchesLevel = levelFilter === "All Levels" || u.level === levelFilter;
    return matchesName && matchesLevel;
  });

  return (
    <>
      <Header />
      <div className="monitor-container">
        <h2 className="monitor-title">🎯 Monitor User Submissions</h2>

        <div className="monitor-buttons">
          <button
            className="monitor-button"
            onClick={() =>
              navigate(`/leaderboard/${levelFilter}`, { state: { users: submissions } })
            }
          >
            🏆 View Leaderboard
          </button>

          <button className="monitor-button">
            <RefreshCcw size={16} /> Refresh
          </button>
        </div>

        <div className="monitor-stats">
          <div><Users size={16} /> Total Users: {totalUsers}</div>
          <div><Award size={16} /> Completed: {completed}</div>
          <div><Trophy size={16} /> Average Score: {avgScore}</div>
        </div>

        <div className="monitor-filters">
          <input
            type="text"
            placeholder="🔍 Search users..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}>
            <option>All Levels</option>
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
        </div>

        <table className="monitor-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Submitted At</th>
              <th>Level</th>
              <th>Score</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredSubmissions.map((u, index) => (
              <tr key={u.id}>
                <td>{index + 1}</td>
                <td>{u.name}</td>
                <td>{u.submittedAt}</td>
                <td className={`level-badge ${u.level.toLowerCase()}`}>{u.level}</td>
                <td>
                  {editingId === u.id ? (
                    <input
                      type="number"
                      value={editScore}
                      onChange={(e) => setEditScore(e.target.value)}
                      onBlur={() => handleSaveScore(u.id)}
                      onKeyDown={(e) => e.key === "Enter" && handleSaveScore(u.id)}
                      autoFocus
                      className="score-input"
                    />
                  ) : (
                    u.score !== null ? u.score : "— Pending —"
                  )}
                </td>
                <td className="monitor-actions">
                  <Pencil size={18} onClick={() => handleStartEditing(u.id, u.score)} />
                  <Eye size={18} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Footer />
    </>
  );
}

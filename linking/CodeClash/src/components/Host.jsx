import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/Host.css';
import Header from '../Shared/Header';
import Footer from '../Shared/Footer';

const API_URL = "http://localhost:3000/challenges";

const Timer = ({ endTime }) => {
  const calculateTimeLeft = () => {
    const diff = Math.max(0, endTime - Date.now());
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const seconds = Math.floor((diff / 1000) % 60);
    return `${hours}h ${minutes}m ${seconds}s`;
  };

  const [timeLeft, setTimeLeft] = useState(calculateTimeLeft());

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft());
    }, 1000);
    return () => clearInterval(timer);
  }, [endTime]);

  return <span className="timer">{timeLeft}</span>;
};

const Host = () => {
  const [form, setForm] = useState({
    title: '',
    description: '',
    duration: 30
  });
  const [challenges, setChallenges] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const fetchChallenges = async () => {
    setLoading(true);
    try {
      const res = await fetch(API_URL);
      const { data } = await res.json();
      setChallenges(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChallenges();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      alert("Title is required");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          end: Date.now() + form.duration * 60000
        })
      });

      const { data, error } = await res.json();
      if (error) throw new Error(error);

      setChallenges(prev => [data, ...prev]);
      setForm({ title: '', description: '', duration: 30 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this challenge permanently?")) return;

    try {
      const res = await fetch(`${API_URL}/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" }
      });

      const { error } = await res.json();
      if (error) throw new Error(error);

      setChallenges(prev => prev.filter(c => c._id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <div className="loading">Loading...</div>;
  if (error) return <div className="error">Error: {error}</div>;

  return (
    <div className="host-container">
      <Header />
      
      <main className="host-content">
        <section className="create-challenge">
          <h2>Create New Challenge</h2>
          <form onSubmit={handleSubmit}>
            <input
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Challenge title"
              required
            />
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Description"
            />
            <select
              name="duration"
              value={form.duration}
              onChange={handleChange}
            >
              <option value={30}>30 minutes</option>
              <option value={60}>1 hour</option>
              <option value={1440}>1 day</option>
              <option value={10080}>1 week</option>
            </select>
            <button type="submit" disabled={loading}>
              {loading ? "Creating..." : "Create Challenge"}
            </button>
          </form>
        </section>

        <section className="challenges-list">
          <h2>Your Challenges</h2>
          {challenges.length === 0 ? (
            <p>No challenges yet</p>
          ) : (
            <ul>
              {challenges.map(challenge => (
                <li key={challenge._id}>
                  <div>
                    <h3>{challenge.title}</h3>
                    <p>{challenge.description}</p>
                    <p>Ends in: <Timer endTime={challenge.end} /></p>
                  </div>
                  <div className="actions">
                    <button onClick={() => navigate(`/monitor/${challenge._id}`)}>
                      View
                    </button>
                    <button 
                      className="delete-btn"
                      onClick={() => handleDelete(challenge._id)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default Host;
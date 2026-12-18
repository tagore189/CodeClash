// src/pages/Host.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/Host.css';
import Header from '../Shared/Header';
import Footer from '../Shared/Footer';
import {
  getChallenges as apiGetChallenges,
  addChallenge as apiAddChallenge,
  deleteChallenge as apiDeleteChallenge,
  updateChallenge as apiUpdateChallenge,
  reassignDeadlines as apiReassignDeadlines
} from '../api/challenges';

const Timer = ({ endTime }) => {
  const calculateTimeLeft = useCallback(() => {
    const diff = Math.max(0, new Date(endTime).getTime() - Date.now());
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const seconds = Math.floor((diff / 1000) % 60);
    return `${hours}h ${minutes}m ${seconds}s`;
  }, [endTime]);

  const [timeLeft, setTimeLeft] = useState(calculateTimeLeft());

  useEffect(() => {
    const timer = setInterval(() => setTimeLeft(calculateTimeLeft()), 1000);
    return () => clearInterval(timer);
  }, [calculateTimeLeft]);

  return <span className="timer-pill">{timeLeft}</span>;
};

const Host = () => {
  const navigate = useNavigate();
  
  // Role-based access control
  useEffect(() => {
    const isLoggedIn = localStorage.getItem("loggedIn") === "true";
    const userType = localStorage.getItem("userType");
    
    if (!isLoggedIn) {
      navigate("/login");
      return;
    }
    
    if (userType === "participant") {
      alert("❌ Access Denied: Participants cannot access host features. Please log in as a host.");
      navigate("/");
      return;
    }
    
    if (userType !== "host") {
      alert("❌ Access Denied: Only hosts can access this page.");
      navigate("/");
      return;
    }
  }, [navigate]);

  const [form, setForm] = useState({
    title: '',
    description: '',
    duration: '',
    difficulty: '',
    image: null
  });
  const [challenges, setChallenges] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    difficulty: '',
    end: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchChallenges = async () => {
    setLoading(true);
    try {
      const data = await apiGetChallenges();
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
    const { name, value, files } = e.target;
    if (name === 'image') {
      setForm(prev => ({ ...prev, [name]: files[0] }));
    } else {
      setForm(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      alert("Title is required");
      return;
    }
    if (!form.duration) {
      alert("Please select a Duration");
      return;
    }
    if (!form.difficulty) {
      alert("Please select a Difficulty");
      return;
    }

    try {
      setLoading(true);
      
      // Create FormData for file upload
      const formData = new FormData();
      formData.append('title', form.title);
      formData.append('description', form.description);
      formData.append('difficulty', form.difficulty);
      formData.append('end', Date.now() + form.duration * 60000);
      
      if (form.image) {
        formData.append('image', form.image);
      }
      
      const data = await apiAddChallenge(formData);
      setChallenges(prev => [data, ...prev]);
      setForm({ title: '', description: '', duration: '', difficulty: '', image: null });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (challenge) => {
    setEditingId(challenge._id);
    setEditForm({
      title: challenge.title || '',
      description: challenge.description || '',
      difficulty: challenge.difficulty || '',
      end: new Date(challenge.end || Date.now()).toISOString().slice(0, 16)
    });
  };

  const cancelEdit = () => setEditingId(null);

  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditForm(prev => ({ ...prev, [name]: value }));
  };

  const saveEdit = async (id) => {
    try {
      const updated = await apiUpdateChallenge(id, {
        title: editForm.title,
        description: editForm.description,
        difficulty: editForm.difficulty,
        end: new Date(editForm.end).toISOString()
      });
      setChallenges(prev => prev.map(c => c._id === id ? updated : c));
      setEditingId(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const bulkReassignDeadlines = async () => {
    try {
      const updates = await apiReassignDeadlines();
      const updatedById = Object.fromEntries((updates || []).map(u => [String(u._id), u]));
      setChallenges(prev => prev.map(c => updatedById[String(c._id)] || c));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this challenge permanently?")) return;
    try {
      const success = await apiDeleteChallenge(id);
      if (success) setChallenges(prev => prev.filter(c => c._id !== id));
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
        {/* Create Challenge */}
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
            <select name="duration" value={form.duration} onChange={handleChange}>
              <option value="" disabled>Duration</option>
              <option value={30}>30 minutes</option>
              <option value={60}>1 hour</option>
              <option value={1440}>1 day</option>
              <option value={10080}>1 week</option>
            </select>
            <select name="difficulty" value={form.difficulty} onChange={handleChange}>
              <option value="" disabled>Difficulty</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
            <div className="image-upload file-input">
              <label className="file-input-text">Challenge Image (Optional):</label>
              <input
                type="file"
                id="image"
                name="image"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={handleChange}
                className="file-input-input"
              />
              <label htmlFor="image" className="file-input-label">Choose File</label>
              <span className="file-input-name">{form.image ? form.image.name : 'No file chosen'}</span>
              {form.image && (
                <div className="image-preview">
                  <img alt="Preview" src={URL.createObjectURL(form.image)} />
                </div>
              )}
            </div>
            <button type="submit" disabled={loading}>
              {loading ? "Creating..." : "Create Challenge"}
            </button>
          </form>
        </section>

        {/* Challenges List */}
        <section className="challenges-list">
          <h2>Your Challenges</h2>
          {challenges.length === 0 ? (
            <p>No challenges yet</p>
          ) : (
            <ul>
              {challenges.map(challenge => (
                <li key={challenge._id}>
                  {/* Edit Mode */}
                  {editingId === challenge._id ? (
                    <div className="edit-mode">
                      <input
                        name="title"
                        value={editForm.title}
                        onChange={handleEditChange}
                        placeholder="Title"
                      />
                      <textarea
                        name="description"
                        value={editForm.description}
                        onChange={handleEditChange}
                        placeholder="Description"
                      />
                      <select
                        name="difficulty"
                        value={editForm.difficulty}
                        onChange={handleEditChange}
                      >
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                      <input
                        type="datetime-local"
                        name="end"
                        value={editForm.end}
                        onChange={handleEditChange}
                      />
                      <div className="actions">
                        <button className="save-btn" onClick={() => saveEdit(challenge._id)}>Save</button>
                        <button className="cancel-btn" onClick={cancelEdit}>Cancel</button>
                        <button className="delete-btn" onClick={() => handleDelete(challenge._id)}>Delete</button>
                      </div>
                    </div>
                  ) : (
                    /* Display Mode */
                    <>
                      <div>
                        <h3>{challenge.title}</h3>
                        {challenge.image && (
                          <div className="challenge-image">
                            <img 
                              src={`http://localhost:5000${challenge.image}`} 
                              alt={challenge.title}
                              style={{ 
                                maxWidth: '200px', 
                                height: 'auto', 
                                borderRadius: '8px',
                                marginBottom: '10px'
                              }}
                            />
                          </div>
                        )}
                        <p>{challenge.description}</p>
                        <p>Ends in: <Timer endTime={challenge.end} /></p>
                        <p>Difficulty: {challenge.difficulty}</p>
                      </div>
                      <div className="actions">
                        <button className='newig' onClick={() => navigate(`/monitor/${challenge._id}`)}>View</button>
                        <button className="btn-edit" onClick={() => startEdit(challenge)}>Edit</button>
                        <button className="delete-btn" onClick={() => handleDelete(challenge._id)}>Delete</button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <button className="btn btn-accent" onClick={bulkReassignDeadlines}>
            Reassign Deadlines (2 weeks apart)
          </button>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default Host;

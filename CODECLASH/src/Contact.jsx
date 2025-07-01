// File: ContactPage.jsx

import React, { useState } from 'react';
import './contact.css'; // Your CSS file path
import { useNavigate } from "react-router-dom";

const ContactPage = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    fullname: '',
    email: '',
    message: '',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const { fullname, email, message } = formData;

    // Simple Validation
    if (!fullname.trim()) {
      alert('Please enter your full name.');
      return;
    }
    if (!email.trim()) {
      alert('Please enter your email.');
      return;
    }
    if (!message.trim()) {
      alert('Please enter your message.');
      return;
    }

    // Form Data Object
    const submittedData = {
      name: fullname.trim(),
      email: email.trim(),
      message: message.trim(),
    };

    console.log('Form submitted successfully:', submittedData);

    alert(`Thank you, ${submittedData.name}! Your message has been submitted.`);

    // Reset the form
    setFormData({
      fullname: '',
      email: '',
      message: '',
    });
  };

  return (
    <div>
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
      

      <main className="contact-container">
        <h2>Contact Us</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="name">FULL NAME:</label>
            <input
              type="text"
              id="name"
              name="fullname"
              value={formData.fullname}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="email">EMAIL:</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="message">MESSAGE:</label>
            <textarea
              id="message"
              name="message"
              rows="5"
              value={formData.message}
              onChange={handleChange}
              required
            />
          </div>

          <button className="submit-btn" type="submit">Submit</button>
        </form>
      </main>

      <footer className="footer">
      <span className="footer-link" onClick={() => navigate("/contact")}>Contact Us</span>
      <span className="footer-link" onClick={() => navigate("/about")}>About Us</span>
      <span className="footer-link" onClick={() => navigate("/terms")}>Terms and Conditions</span>
      <span>@codeclash_coding</span>
    </footer>
    </div>
  );
};

export default ContactPage;
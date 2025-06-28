// File: ContactPage.jsx

import React, { useState } from 'react';
import './contact.css'; // Your CSS file path

const ContactPage = () => {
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
      <header>
        <div className="logo">
          <img src="codeclash logo.png" alt="CodeClash Logo" className="logo-img" />
          <span className="logo-text">CODECLASH</span>
        </div>
        <nav>
          <span className="icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className="lucide lucide-bell">
              <path d="M10.268 21a2 2 0 0 0 3.464 0" />
              <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
            </svg>
          </span>
          <span className="icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className="lucide lucide-user-round-pen">
              <path d="M2 21a8 8 0 0 1 10.821-7.487" />
              <path d="M21.378 16.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />
              <circle cx="10" cy="8" r="5" />
            </svg>
          </span>
          <span className="icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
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

      <footer>
        <span>Contact Us</span>
        <span>About us</span>
        <span>Terms and conditions</span>
        <span>@codeclash_coding</span>
      </footer>
    </div>
  );
};

export default ContactPage;

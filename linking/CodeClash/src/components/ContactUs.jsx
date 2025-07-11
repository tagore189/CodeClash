import React, { useState } from 'react';
import '../styles/ContactUs.css';
import { useNavigate } from "react-router-dom";
import Header from '../Shared/Header';     // ✅ Using common header
import Footer from '../Shared/Footer';     // ✅ Add footer for consistency

const ContactPage = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    fullname: '',
    email: '',
    message: '',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const { fullname, email, message } = formData;

    if (!fullname.trim()) return alert('Please enter your full name.');
    if (!email.trim()) return alert('Please enter your email.');
    if (!message.trim()) return alert('Please enter your message.');

    alert(`Thank you, ${fullname.trim()}! Your message has been submitted.`);
    console.log('Form submitted:', formData);

    setFormData({ fullname: '', email: '', message: '' });
  };

  return (
    <>
      <Header />

      <div className="contact-page-container">
        <main className="contact-container">
          <h2 className="contact-heading">Contact Us</h2>
          <form className="contact-form" onSubmit={handleSubmit}>
            <div className="contact-form-group">
              <label htmlFor="fullname">Full Name:</label>
              <input
                type="text"
                id="fullname"
                name="fullname"
                value={formData.fullname}
                onChange={handleChange}
                required
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="email">Email:</label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="message">Message:</label>
              <textarea
                id="message"
                name="message"
                rows="5"
                value={formData.message}
                onChange={handleChange}
                required
              />
            </div>

            <button className="contact-submit-btn" type="submit">Submit</button>
          </form>
        </main>
      </div>

      <Footer />
    </>
  );
};

export default ContactPage;

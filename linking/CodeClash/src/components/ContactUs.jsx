import React, { useState } from 'react';
import '../styles/ContactUs.css';
import { useNavigate } from "react-router-dom";
import Header from '../Shared/Header';
import Footer from '../Shared/Footer';
import { sendContact } from "../api/contact";

const ContactPage = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    fullname: '',
    email: '',
    subject: '',
    phone: '',
    message: '',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      // Send 'name' instead of 'fullname' to match backend
      await sendContact({
        name: formData.fullname,
        email: formData.email,
        message: formData.message,
        subject: formData.subject, // optional
        phone: formData.phone      // optional
      });

      alert(`Thanks, ${formData.fullname}! We'll get back to you soon.`);
      setFormData({ fullname: "", email: "", subject: "", phone: "", message: "" });
    } catch (err) {
      console.error("❌ Error:", err);
      alert("Something went wrong. Please try again.");
    }
  };

  return (
    <>
      <Header />
      <div className="contact-page-container">
        <main className="contact-container">
          <h2 className="contact-heading">Say Hello</h2>
          <p className="contact-subtext">We’ll get back to you shortly.</p>

          <form className="contact-form" onSubmit={handleSubmit}>
            <div className="contact-form-group">
              <label htmlFor="fullname">Full Name</label>
              <input
                type="text"
                id="fullname"
                name="fullname"
                value={formData.fullname}
                onChange={handleChange}
                placeholder="e.g. Jane Doe"
                required
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="email">Email Address</label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="e.g. jane@example.com"
                required
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="phone">Phone (optional)</label>
              <input
                type="tel"
                id="phone"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="e.g. +91 98765 43210"
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="subject">Subject</label>
              <input
                type="text"
                id="subject"
                name="subject"
                value={formData.subject}
                onChange={handleChange}
                placeholder="Reason for contacting"
                required
              />
            </div>

            <div className="contact-form-group">
              <label htmlFor="message">Message</label>
              <textarea
                id="message"
                name="message"
                rows="5"
                value={formData.message}
                onChange={handleChange}
                placeholder="Type your message here..."
                required
              />
            </div>

            <button className="contact-submit-btn" type="submit">Send Message</button>
          </form>
        </main>
      </div>
      <Footer />
    </>
  );
};

export default ContactPage;

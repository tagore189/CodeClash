import React, { useState } from 'react';
import '../styles/ContactUs.css';
import { useNavigate } from "react-router-dom";
import Header from '../Shared/Header';
import Footer from '../Shared/Footer';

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

  const handleSubmit = (e) => {
    e.preventDefault();
    const { fullname, email, subject, message } = formData;

    if (!fullname.trim()) return alert('Please enter your full name.');
    if (!email.trim()) return alert('Please enter your email.');
    if (!subject.trim()) return alert('Please enter a subject.');
    if (!message.trim()) return alert('Please enter your message.');

    alert(`Thanks, ${fullname.trim()}! We'll get back to you soon.`);
    console.log('Submitted Data:', formData);

    setFormData({ fullname: '', email: '', subject: '', phone: '', message: '' });
  };

  return (
    <>
      <Header />

      <div className="contact-page-container">
        <main className="contact-container">
          <h2 className="contact-heading">Get in Touch</h2>
          <p className="contact-subtext">We’d love to hear from you! Fill out the form below and we’ll respond as soon as we can.</p>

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

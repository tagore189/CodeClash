import { useState } from "react";
import { sendContact } from "../api/contact";
import { Button, Input, Label, Textarea, Alert } from "./ui/components";
import "../styles/public.css";

export default function ContactPage() {
  const [formData, setFormData] = useState({
    fullname: "",
    email: "",
    subject: "",
    phone: "",
    message: "",
  });
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setNotice(null);
    setLoading(true);
    try {
      await sendContact({
        name: formData.fullname,
        email: formData.email,
        message: formData.message,
        subject: formData.subject,
        phone: formData.phone,
      });
      setNotice({ tone: "success", text: "Your message was sent." });
      setFormData({ fullname: "", email: "", subject: "", phone: "", message: "" });
    } catch {
      setNotice({ tone: "error", text: "Unable to send your message. Check your details and try again." });
    }
    setLoading(false);
  };

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <header className="page-header">
        <h1>Say hello</h1>
        <p className="page-lead">We'll get back to you shortly.</p>
      </header>

      <div className="form-group">
        <Label htmlFor="contact-fullname">Full name</Label>
        <Input
          id="contact-fullname"
          name="fullname"
          type="text"
          value={formData.fullname}
          onChange={handleChange}
          placeholder="Jane Doe"
          required
          disabled={loading}
        />
      </div>

      <div className="form-group">
        <Label htmlFor="contact-email">Email address</Label>
        <Input
          id="contact-email"
          name="email"
          type="email"
          value={formData.email}
          onChange={handleChange}
          placeholder="jane@example.com"
          required
          disabled={loading}
        />
      </div>

      <div className="form-group">
        <Label htmlFor="contact-phone">Phone (optional)</Label>
        <Input
          id="contact-phone"
          name="phone"
          type="tel"
          value={formData.phone}
          onChange={handleChange}
          placeholder="+91 98765 43210"
          disabled={loading}
        />
      </div>

      <div className="form-group">
        <Label htmlFor="contact-subject">Subject</Label>
        <Input
          id="contact-subject"
          name="subject"
          type="text"
          value={formData.subject}
          onChange={handleChange}
          placeholder="Reason for contacting"
          required
          disabled={loading}
        />
      </div>

      <div className="form-group">
        <Label htmlFor="contact-message">Message</Label>
        <Textarea
          id="contact-message"
          name="message"
          value={formData.message}
          onChange={handleChange}
          placeholder="Type your message here..."
          required
          disabled={loading}
        />
      </div>

      <Button type="submit" variant="primary" size="lg" loading={loading} disabled={loading}>
        {loading ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}

import React from 'react';
import '../styles/TermsAndConditions.css';
import Header from '../Shared/Header';     // ✅ Correct Header
import Footer from '../Shared/Footer';     // ✅ Add footer

function TermsAndConditions() {
  return (
    <div>
      <Header />

      <div className="terms-page-container">
        <h2 className="terms-heading">📄 Terms & Conditions – CodeClash</h2>
        <p className="terms-last-updated">Last Updated: 15/07/2025</p>

        <p>Welcome to CodeClash!</p>
        <p>
          We're excited to have you on our competitive storytelling and web design platform.
          By accessing or using this website, you agree to the following Terms & Conditions.
          Please read them carefully.
        </p>

        <ol className="terms-list">
          <li>
            <strong>Eligibility:</strong>
            <ul>
              <li>Users must be 13 years or older to participate.</li>
              <li>Registration and identity verification may be required to join races.</li>
              <li>All submissions must be your original work — AI-generated or plagiarized content is strictly prohibited.</li>
            </ul>
          </li>

          <li>
            <strong>Use of the Platform:</strong>
            <ul>
              <li>Participants compete by building one-page websites using HTML, CSS, and JavaScript.</li>
              <li>Each race has specific guidelines, themes, and time limits that must be followed.</li>
              <li>Submissions must be safe, respectful, and free from malicious code.</li>
            </ul>
          </li>

          <li>
            <strong>Intellectual Property:</strong>
            <ul>
              <li>You retain full rights to the code and stories you create.</li>
              <li>
                By submitting your work, you grant CodeClash the right to:
                <ul>
                  <li>Feature your submission on the platform homepage.</li>
                  <li>Publicly showcase it in non-commercial promotions.</li>
                </ul>
              </li>
              <li>We do not claim ownership, and we will never sell, redistribute, or modify your work without your consent.</li>
            </ul>
          </li>

          <li>
            <strong>Templates and Iteration:</strong>
            <ul>
              <li>Winning submissions may be selected by admins for future races.</li>
              <li>Future participants may be required to build upon specific elements from templates.</li>
            </ul>
          </li>

          <li>
            <strong>Leaderboards and Rewards:</strong>
            <ul>
              <li>Participants earn points for submissions and wins.</li>
              <li>Points contribute to a public leaderboard.</li>
              <li>Rewards include badges, profiles, and rankings — these are non-monetary.</li>
              <li>Misconduct results in disqualification or bans.</li>
            </ul>
          </li>

          <li>
            <strong>Code of Conduct:</strong>
            <ul>
              <li>Use the platform with respect and fairness.</li>
              <li>Refrain from hateful, explicit, or offensive content.</li>
              <li>Plagiarism is prohibited unless permitted by copyright rules.</li>
              <li>We reserve the right to remove violations.</li>
            </ul>
          </li>

          <li>
            <strong>Limitation of Liability:</strong>
            <ul>
              <li>CodeClash is provided “as-is.” We do not guarantee uninterrupted access or performance.</li>
              <li>We are not liable for data loss or technical issues.</li>
            </ul>
          </li>

          <li>
            <strong>Privacy Policy:</strong>
            <ul>
              <li>We collect minimal data (username, email) to operate the platform.</li>
              <li>We do not sell or spam your information.</li>
              <li>Refer to our full Privacy Policy for details.</li>
            </ul>
          </li>

          <li>
            <strong>Changes to Terms:</strong>
            <ul>
              <li>We may revise these Terms anytime. Continued use implies acceptance.</li>
             <li>
  For questions: 📩 
  <a 
    href="mailto:codeclash@gmail.com?subject=Query%20Regarding%20CodeClash%20Terms&body=Hi%20CodeClash%20Team%2C%0A%0AI%20have%20a%20question%20regarding%20the%20terms%20and%20conditions.%0A%0AThanks!"
    className="email-link"
  >
    codeclash@gmail.com
  </a>
</li>
            </ul>
          </li>
        </ol>
      </div>

      <Footer />
    </div>
  );
}

export default TermsAndConditions;

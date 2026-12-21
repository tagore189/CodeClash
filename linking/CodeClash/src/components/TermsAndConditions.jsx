import { Card } from "./ui/components";
import "../styles/public.css";

export default function TermsAndConditions() {
  return (
    <main className="public-page" id="cc-main-content" tabIndex="-1">
      <article className="prose">
        <header className="page-header">
          <h1>Terms &amp; Conditions</h1>
          <p>Last updated: 15/07/2025</p>
        </header>

        <p>
          Welcome to CodeClash! We are excited to have you on our competitive storytelling and web design platform. By
          accessing or using this website, you agree to the following Terms &amp; Conditions. Please read them carefully.
        </p>

        <section>
          <h2>1. Eligibility</h2>
          <ul>
            <li>Users must be 13 years or older to participate.</li>
            <li>Registration and identity verification may be required to join races.</li>
            <li>All submissions must be your original work — AI-generated or plagiarized content is strictly prohibited.</li>
          </ul>
        </section>

        <section>
          <h2>2. Use of the platform</h2>
          <ul>
            <li>Participants compete by building one-page websites using HTML, CSS, and JavaScript.</li>
            <li>Each race has specific guidelines, themes, and time limits that must be followed.</li>
            <li>Submissions must be safe, respectful, and free from malicious code.</li>
          </ul>
        </section>

        <section>
          <h2>3. Intellectual property</h2>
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
        </section>

        <section>
          <h2>4. Templates and iteration</h2>
          <ul>
            <li>Winning submissions may be selected by admins for future races.</li>
            <li>Future participants may be required to build upon specific elements from templates.</li>
          </ul>
        </section>

        <section>
          <h2>5. Leaderboards and rewards</h2>
          <ul>
            <li>Participants earn points for submissions and wins.</li>
            <li>Points contribute to a public leaderboard.</li>
            <li>Rewards include badges, profiles, and rankings — these are non-monetary.</li>
            <li>Misconduct results in disqualification or bans.</li>
          </ul>
        </section>

        <section>
          <h2>6. Code of conduct</h2>
          <ul>
            <li>Use the platform with respect and fairness.</li>
            <li>Refrain from hateful, explicit, or offensive content.</li>
            <li>Plagiarism is prohibited unless permitted by copyright rules.</li>
            <li>We reserve the right to remove violations.</li>
          </ul>
        </section>

        <section>
          <h2>7. Limitation of liability</h2>
          <ul>
            <li>CodeClash is provided “as-is.” We do not guarantee uninterrupted access or performance.</li>
            <li>We are not liable for data loss or technical issues.</li>
          </ul>
        </section>

        <section>
          <h2>8. Privacy</h2>
          <ul>
            <li>We collect minimal data (username, email) to operate the platform.</li>
            <li>We do not sell or spam your information.</li>
            <li>Refer to our full Privacy Policy for details.</li>
          </ul>
        </section>

        <section>
          <h2>9. Changes to terms</h2>
          <ul>
            <li>We may revise these terms at any time. Continued use implies acceptance.</li>
            <li>
              For questions:
              <a
                href="mailto:codeclash@gmail.com?subject=Query%20Regarding%20CodeClash%20Terms&body=Hi%20CodeClash%20Team%2C%0A%0AI%20have%20a%20question%20regarding%20the%20terms%20and%20conditions.%0A%0AThanks!"
              >
                codeclash@gmail.com
              </a>
            </li>
          </ul>
        </section>

        <Card title="Questions?">
          <p>Contact us through the <a href="/contact">contact page</a> for any inquiries about these terms.</p>
        </Card>
      </article>
    </main>
  );
}

import { useNavigate, Link } from "react-router-dom";
import { Button, Card } from "./ui/components";
import { Code2, Trophy, Zap, Users, ShieldCheck, Layers } from "lucide-react";
import "../styles/home.css";

function WorkspaceIllustration() {
  return (
    <svg viewBox="0 0 800 520" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="CodeClash product workspace">
      <defs>
        <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--color-primary)" />
          <stop offset="100%" stopColor="var(--color-primary-action)" />
        </linearGradient>
        <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur in="SourceAlpha" stdDeviation={12} />
          <feOffset dx={0} dy={8} result="offsetblur" />
          <feComponentTransfer>
            <feFuncA type="linear" slope={0.18} />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <rect width="800" height="520" rx="24" fill="var(--color-surface)" stroke="var(--color-border)" />

      <rect x="32" y="32" width="260" height="44" rx="6" fill="var(--color-surface-raised)" />
      <rect x="32" y="96" width="160" height="24" rx="4" fill="var(--color-surface-raised)" />
      <rect x="32" y="136" width="110" height="24" rx="4" fill="var(--color-surface-raised)" />
      <rect x="32" y="184" width="76" height="12" rx="2" fill="var(--color-surface-raised)" />

      <rect x="316" y="32" width="452" height="44" rx="6" fill="var(--color-surface-raised)" />
      <rect x="316" y="96" width="260" height="18" rx="3" fill="var(--color-surface-raised)" />
      <rect x="316" y="124" width="180" height="14" rx="2" fill="var(--color-surface-raised)" />
      <rect x="316" y="148" width="120" height="12" rx="2" fill="var(--color-surface-raised)" />

      <rect x="32" y="224" width="736" height="264" rx="12" fill="var(--color-canvas)" stroke="var(--color-border)" />

      <rect x="52" y="248" width="320" height="16" rx="4" fill="var(--color-surface-raised)" />
      <rect x="52" y="276" width="200" height="14" rx="3" fill="var(--color-surface-raised)" />
      <rect x="52" y="304" width="140" height="14" rx="3" fill="var(--color-surface-raised)" />
      <rect x="52" y="332" width="280" height="16" rx="4" fill="var(--color-surface-raised)" />
      <rect x="52" y="360" width="220" height="14" rx="3" fill="var(--color-surface-raised)" />
      <rect x="52" y="388" width="160" height="14" rx="3" fill="var(--color-surface-raised)" />

      <rect x="396" y="248" width="320" height="160" rx="8" fill="var(--color-surface)" stroke="var(--color-border)" />
      <rect x="416" y="268" width="140" height="14" rx="3" fill="var(--color-surface-raised)" />
      <rect x="416" y="296" width="90" height="14" rx="3" fill="var(--color-surface-raised)" />
      <rect x="416" y="324" width="200" height="16" rx="4" fill="var(--color-surface-raised)" />
      <rect x="416" y="352" width="160" height="14" rx="3" fill="var(--color-surface-raised)" />
      <rect x="416" y="380" width="110" height="14" rx="3" fill="var(--color-surface-raised)" />

      <rect x="52" y="420" width="44" height="44" rx="8" fill="var(--color-primary)" />
      <path d="M 74 442 L 74 462 L 94 442 Z" fill="var(--color-on-primary)" />

      <rect x="396" y="420" width="304" height="68" rx="8" fill="var(--color-canvas)" stroke="var(--color-border)" />
      <circle cx="420" cy="442" r="6" fill="var(--color-border)" />
      <circle cx="438" cy="442" r="6" fill="var(--color-border)" />
      <circle cx="456" cy="442" r="6" fill="var(--color-border)" />
      <rect x="472" y="428" width="210" height="36" rx="6" fill="var(--color-surface-raised)" />
    </svg>
  );
}

export default function Home() {
  const navigate = useNavigate();

  const handleExploreChallenges = () => {
    navigate("/prompt");
  };

  const handleHostContest = () => {
    const loggedIn = localStorage.getItem("loggedIn") === "true";
    if (loggedIn) {
      navigate("/host");
    } else {
      navigate("/login", { state: { fromHome: true } });
    }
  };

  return (
    <main className="home-shell" id="cc-main-content" tabIndex="-1">
      <section className="home-hero">
        <div className="home-hero-content">
          <span className="home-hero-kicker">Competitive coding arena</span>
          <h1>Code. <span className="accent">Compete.</span> Create.</h1>
          <p>
            Build interactive, theme-driven web pages under time constraints. Race against other developers,
            submit your work, and climb the leaderboard&#8212;all in the browser, using HTML, CSS, and JavaScript.
          </p>
          <div className="home-hero-actions">
            <Button variant="primary" size="lg" onClick={handleExploreChallenges}>
              Explore Challenges
            </Button>
            <Button variant="secondary" size="lg" onClick={handleHostContest}>
              Host a Contest
            </Button>
          </div>
        </div>
        <div className="home-illustration">
          <WorkspaceIllustration />
        </div>
      </section>

      <section className="home-capabilities" aria-labelledby="capabilities-heading">
        <div className="home-section-header">
          <h2 id="capabilities-heading">Platform capabilities</h2>
          <p>Everything you need to build, compete, and review&#8212;without leaving the browser.</p>
        </div>
        <div className="home-capabilities-grid">
          <Card title="Live code editor">
            <p className="home-capability-text">Multi-file editor with real-time preview, draft saving, and one-click submission.</p>
          </Card>
          <Card title="Timed challenges">
            <p className="home-capability-text">Theme-based races with deadlines, difficulty levels, and expired-challenge lockout.</p>
          </Card>
          <Card title="Leaderboards">
            <p className="home-capability-text">Participant and host standings with graded submissions and public rankings.</p>
          </Card>
          <Card title="Host tooling">
            <p className="home-capability-text">Create, edit, and delete challenges, upload images, manage deadlines, and grade submissions.</p>
          </Card>
          <Card title="Submission review">
            <p className="home-capability-text">Live host monitor with participant code and preview updates, plus code review and scoring.</p>
          </Card>
          <Card title="Profile &amp; portfolio">
            <p className="home-capability-text">Track your submissions, points, and avatar&#8212;a public record of your competitive work.</p>
          </Card>
        </div>
      </section>

      <section className="home-how-it-works" aria-labelledby="works-heading">
        <div className="home-section-header">
          <h2 id="works-heading">How CodeClash works</h2>
          <p>Pick a challenge, build under pressure, submit, and see how you rank.</p>
        </div>
        <div className="home-steps-grid">
          <article className="home-step-card">
            <span className="home-step-number">1</span>
            <h3>Choose a challenge</h3>
            <p>Browse challenges, select a difficulty level, and enter the competition workspace.</p>
          </article>
          <article className="home-step-card">
            <span className="home-step-number">2</span>
            <h3>Build your solution</h3>
            <p>Edit HTML, CSS, and JavaScript files with a live preview and one-second draft debounce.</p>
          </article>
          <article className="home-step-card">
            <span className="home-step-number">3</span>
            <h3>Submit and compete</h3>
            <p>Send your submission before the deadline. One intentional submit creates one graded record.</p>
          </article>
          <article className="home-step-card">
            <span className="home-step-number">4</span>
            <h3>See your rank</h3>
            <p>Graded submissions appear on the leaderboard with points and standings.</p>
          </article>
        </div>
      </section>

      <section className="home-benefits" aria-labelledby="benefits-heading">
        <div className="home-benefit-panel">
          <h3 id="benefits-heading">For participants</h3>
          <p>Compete in timed coding races, build a public portfolio of submissions, and track your progress on the leaderboard.</p>
          <ul className="home-benefit-list">
            <li className="home-benefit-item"><span className="check">&#10003;</span><p>Theme-based challenges with difficulty levels</p></li>
            <li className="home-benefit-item"><span className="check">&#10003;</span><p>Live editor with real-time preview</p></li>
            <li className="home-benefit-item"><span className="check">&#10003;</span><p>Graded submissions and public rankings</p></li>
            <li className="home-benefit-item"><span className="check">&#10003;</span><p>Profile, points, and avatar</p></li>
          </ul>
        </div>
        <div className="home-benefit-panel">
          <h3>For hosts</h3>
          <p>Create and manage contests, upload challenge assets, set deadlines, and grade participant submissions.</p>
          <ul className="home-benefit-list">
            <li className="home-benefit-item"><span className="check">&#10003;</span><p>Challenge creation, editing, and deletion</p></li>
            <li className="home-benefit-item"><span className="check">&#10003;</span><p>Image upload and deadline management</p></li>
            <li className="home-benefit-item"><span className="check">&#10003;</span><p>Live monitoring and code review</p></li>
            <li className="home-benefit-item"><span className="check">&#10003;</span><p>Host leaderboard and grading</p></li>
          </ul>
        </div>
      </section>
    </main>
  );
}

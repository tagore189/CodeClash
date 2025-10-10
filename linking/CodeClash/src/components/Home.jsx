import React, { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import "../styles/Home.css";

const TechBackground = () => {
  const codeSnippets = [
    '{ display: flex }', 'const [state, setState]', 'npm install', 'git commit -m',
    'function() {', 'import React', 'export default', 'async await', 'useState()',
    'className=""', 'onClick={() =>', 'return (', 'JSON.stringify', 'localStorage.setItem',
    'navigate("/login")', 'useEffect(() => {', '</div>', 'padding: 20px', 'background-color:',
    'transition: all', 'hover:scale-105', 'border-radius: 8px', 'box-shadow: 0 4px',
    'font-weight: bold', 'color: #ffffff', 'margin: 10px', 'position: absolute',
    'z-index: 999', 'transform: rotate', 'animation: spin', 'border: 1px solid',
    'flex-direction: column', 'justify-content: center', 'align-items: center',
    'width: 100%', 'height: 100vh', 'overflow: hidden', 'cursor: pointer',
    'text-decoration: none', 'font-family: Arial', 'line-height: 1.5',
    'letter-spacing: 1px', 'text-transform: uppercase', 'opacity: 0.8',
    'visibility: visible', 'pointer-events: none', 'user-select: none',
    'white-space: nowrap', 'word-wrap: break-word', 'text-overflow: ellipsis',
    'max-width: 200px', 'min-height: 50px', 'box-sizing: border-box',
    'vertical-align: middle', 'text-align: center', 'float: left',
    'clear: both', 'position: relative', 'top: 0', 'left: 0', 'right: 0',
    'bottom: 0', 'margin-top: 20px', 'margin-bottom: 20px', 'padding-left: 15px',
    'padding-right: 15px', 'border-top: 2px solid', 'border-bottom: 2px solid',
    'background-image: linear-gradient', 'background-size: cover', 'background-repeat: no-repeat',
    'background-position: center', 'filter: blur(2px)', 'backdrop-filter: blur(10px)',
    'mix-blend-mode: multiply', 'object-fit: cover', 'resize: both',
    'scroll-behavior: smooth', 'list-style: none', 'outline: none',
    'border-collapse: collapse', 'table-layout: fixed', 'caption-side: top',
    'empty-cells: show', 'border-spacing: 0', 'counter-reset: section',
    'counter-increment: section', 'content: counter(section)', 'quotes: none',
    'page-break-before: always', 'page-break-after: avoid', 'orphans: 2',
    'widows: 2', 'column-count: 3', 'column-gap: 20px', 'column-rule: 1px solid',
    'break-inside: avoid', 'hyphens: auto', 'word-break: break-all',
    'writing-mode: horizontal-tb', 'text-orientation: mixed', 'unicode-bidi: normal',
    'direction: ltr', 'tab-size: 4', 'font-variant: normal', 'font-stretch: normal',
    'font-size-adjust: none', 'font-kerning: auto', 'font-feature-settings: normal',
    'font-variation-settings: normal', 'text-indent: 0', 'text-shadow: 1px 1px 2px',
    'text-stroke: 1px', 'text-emphasis: filled', 'text-combine-upright: none',
    'text-underline-position: auto', 'text-decoration-line: none', 'text-decoration-style: solid',
    'text-decoration-color: currentColor', 'text-decoration-thickness: auto', 'text-underline-offset: auto',
    'caret-color: auto', 'accent-color: auto', 'appearance: none', 'cursor: default',
    'touch-action: auto', 'pointer-events: auto', 'will-change: auto', 'contain: none',
    'isolation: auto', 'mask: none', 'clip-path: none', 'shape-outside: none',
    'shape-margin: 0', 'shape-image-threshold: 0', 'offset: none', 'rotate: none',
    'scale: none', 'translate: none', 'transform-origin: 50% 50%', 'transform-style: flat',
    'perspective: none', 'perspective-origin: 50% 50%', 'backface-visibility: visible'
  ];

  const techSymbols = [
    '</>', '{}', '[]', '()', '&&', '||', '=>', '===', '!==', '++', '--',
    '+=', '-=', '*=', '/=', '??', '?.', '...', 'fn', 'var', 'let', 'const',
    '!', '@', '#', '$', '%', '^', '&', '*', '~', '`', '|', '\\', '/', '?',
    ':', ';', '"', "'", '<', '>', ',', '.', '-', '_', '+', '=', '[', ']',
    '{', '}', '(', ')', 'if', 'else', 'for', 'while', 'do', 'switch', 'case',
    'break', 'continue', 'return', 'try', 'catch', 'finally', 'throw', 'new',
    'this', 'super', 'class', 'extends', 'implements', 'interface', 'enum',
    'type', 'namespace', 'module', 'import', 'export', 'from', 'as', 'default',
    'async', 'await', 'promise', 'then', 'catch', 'resolve', 'reject',
    'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'console.log',
    'document', 'window', 'localStorage', 'sessionStorage', 'JSON', 'Math',
    'Date', 'Array', 'Object', 'String', 'Number', 'Boolean', 'RegExp',
    'Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError',
    'null', 'undefined', 'true', 'false', 'NaN', 'Infinity', 'void', 'typeof',
    'instanceof', 'in', 'delete', 'with', 'debugger', 'arguments', 'Tagore', 'Varnika', 'Jayanth', 'Hasmitha',
  ];

  return (
    <div className="tech-background">
      {codeSnippets.map((snippet, index) => (
        <div key={`snippet-${index}`} className="floating-code"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 5}s`,
            animationDuration: `${3 + Math.random() * 4}s`,
          }}
        >
          {snippet}
        </div>
      ))}
      {techSymbols.map((symbol, index) => (
        <div key={`symbol-${index}`} className="floating-symbol"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${index * 0.5}s`,
            fontSize: `${14 + Math.random() * 8}px`,
          }}
        >
          {symbol}
        </div>
      ))}
      {Array.from({ length: 50 }, (_, index) => (
        <div key={`binary-${index}`} className="floating-binary"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 8}s`,
          }}
        >
          {Math.random() > 0.5 ? '101010101010' : '010101010101'}
        </div>
      ))}
      {Array.from({ length: 30 }, (_, index) => (
        <div key={`tech-${index}`} className="floating-tech"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 6}s`,
            fontSize: `${12 + Math.random() * 6}px`,
          }}
        >
          {['HTML', 'CSS', 'JS', 'Karthik', 'Raghavendra', 'Node', 'API', 'JSON', 'HTTP', 'REST', 'SQL'][Math.floor(Math.random() * 10)]}
        </div>
      ))}
      <div className="grid-overlay"></div>
    </div>
  );
};

const Home = () => {
  const navigate = useNavigate();

  // Check if user is logged in and their role
  const isLoggedIn = localStorage.getItem("loggedIn") === "true";
  const userType = localStorage.getItem("userType");
  const isParticipant = userType === "participant";
  const isHost = userType === "host";

  const handleChoice = (type) => {
    localStorage.setItem("userType", type);

    // If already logged in, go directly to their page
    if (localStorage.getItem("loggedIn") === "true") {
      navigate(type === "host" ? "/host" : "/prompt");
    } else {
      navigate("/login");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("userType");
    localStorage.removeItem("token");
    navigate("/");
  };

  return (
    <div className="home-page">
      <header className="header">
        <div className="logo-side-by-side" onClick={() => navigate("/")}>
          <img src="/logo.jpg" alt="Logo" className="compiler-logo" />
          <span className="logo-text">CODECLASH</span>
        </div>
        <div className="home-nav-group">
  <span onClick={() => navigate("/prompt")} className="nav-link">Home</span>
  <span onClick={() => navigate("/about")} className="nav-link">About</span>
  <span onClick={() => navigate("/contact")} className="nav-link">Contact</span>
  <span onClick={() => navigate("/leaderboard")} className="nav-link">Leaderboard</span>
  {isLoggedIn ? (
    <>
      <button onClick={() => navigate("/profile")} className="home-header-btn">Profile</button>
      <button onClick={handleLogout} className="home-header-btn logout-btn">Logout</button>
    </>
  ) : (
    <>
      <button onClick={() => navigate("/login")} className="home-header-btn">Login</button>
      <button onClick={() => navigate("/signup")} className="home-header-btn">Signup</button>
    </>
  )}
</div>

        
      </header>

      <section className="hero-section">
        <TechBackground />
        <div className="hero-content">
          <h1 className="hero-heading">Code. Compete. Create.</h1>
          <p className="hero-subtitle">Race to build Interactive websites</p>
          <div className="hero-buttons-top">
            <button
              className="action-button"
              onClick={() => handleChoice("participant")}
            >
              JOIN THE RACE
            </button>
            <button
              className="action-button"
              onClick={() => handleChoice("host")}
            >
              HOST THE RACE
            </button>
          </div>
        </div>
      </section>

      <section className="how-it-works">
        <h2 className="section-heading">How the story based race works?</h2>
        <div className="steps">
          <div className="step-box">
            <div className="step">
              <h3 className="highlight-title"> Create✨</h3>
              <p className="step-text">Build a website, your pace, our theme.</p>
            </div>
          </div>
          <div className="step-box">
            <div className="step">
              <h3 className="highlight-title"> Compete🐢</h3>
              <p className="step-text">Build better. Build faster. Own the theme.</p>
            </div>
          </div>
          <div className="step-box">
            <div className="step">
              <h3 className="highlight-title"> Evolve🤺</h3>
              <p className="step-text">Adapt. Create. Evolve to lead.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="cta-area">
        <p className="cta-description">Gamified storytelling for coders of all levels</p>
        <div className="hero-buttons">
          {!isLoggedIn ? (
            // Show both options for non-logged-in users
            <>
              <button
                className="action-button"
                onClick={() => handleChoice("participant")}
              >
                START RACING NOW
              </button>
              <button
                className="action-button"
                onClick={() => handleChoice("host")}
              >
                CREATE CONTEST
              </button>
            </>
          ) : isParticipant ? (
            // Show only participant options for logged-in participants
            <>
              <button
                className="action-button"
                onClick={() => navigate("/prompt")}
              >
                START RACING NOW
              </button>
              <button
                className="action-button secondary"
                onClick={() => navigate("/leaderboard")}
              >
                VIEW LEADERBOARD
              </button>
            </>
          ) : isHost ? (
            // Show only host options for logged-in hosts
            <>
              <button
                className="action-button"
                onClick={() => navigate("/host")}
              >
                CREATE CONTEST
              </button>
              <button
                className="action-button secondary"
                onClick={() => navigate("/leaderboard")}
              >
                VIEW LEADERBOARD
              </button>
            </>
          ) : (
            // Fallback for any other logged-in users
            <>
              <button
                className="action-button"
                onClick={() => navigate("/prompt")}
              >
                START RACING NOW
              </button>
              <button
                className="action-button secondary"
                onClick={() => navigate("/leaderboard")}
              >
                VIEW LEADERBOARD
              </button>
            </>
          )}
        </div>
      </section>

      <footer className="home-footer">
        <div className="home-footer-content">
          <div className="home-footer-section">
            <h3 className="home-footer-title">CodeClash</h3>
            <p className="home-footer-text">
              A creative coding arena where developers race with imagination and code to build inspiring, interactive experiences.
            </p>
          </div>
          <div className="home-footer-section">
            <h4 className="home-footer-subtitle">Quick Links</h4>
            <Link to="/about">About Us</Link>
            <Link to="/contact">Contact Us</Link>
            <Link to="/terms">Terms & Conditions</Link>
            <Link to="/leaderboard">Leaderboard</Link>
          </div>
          <div className="home-footer-section">
            <h4 className="home-footer-subtitle">Contact Info</h4>
            <p className="home-footer-text">📧 support@codeclash.dev</p>
            <p className="home-footer-text">📞 +91 98765 43210</p>
            <p className="home-footer-copy">© {new Date().getFullYear()} CodeClash. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Home;
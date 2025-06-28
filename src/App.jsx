import './App.css';
import codeclashLogo from './assets/codeclash_logo.png';

function App() {
  const handleLevelClick = (level) => {
    alert(`You selected the ${level} level!`);
  };

  const handleHostClick = () => {
    alert("You will be redirected to the competition hosting page soon!");
    setTimeout(() => {
      window.location.href = "/host-competition";
    }, 2000);
  };

  return (
    <div className="App">
      <header>
        <div className="left-header">
          <img src={codeclashLogo} alt="CodeClash Logo" />
          <h1>CODECLASH</h1>
        </div>
        <nav className="icons">
          <span className="icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.268 21a2 2 0 0 0 3.464 0" />
              <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
            </svg>
          </span>
          <span className="icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 21a8 8 0 0 1 10.821-7.487" />
              <path d="M21.378 16.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />
              <circle cx="10" cy="8" r="5" />
            </svg>
          </span>
          <span className="icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="21" y1="4" x2="14" y2="4" />
              <line x1="10" y1="4" x2="3" y2="4" />
              <line x1="21" y1="12" x2="12" y2="12" />
              <line x1="8" y1="12" x2="3" y2="12" />
              <line x1="21" y1="20" x2="16" y2="20" />
              <line x1="12" y1="20" x2="3" y2="20" />
              <line x1="14" y1="2" x2="14" y2="6" />
              <line x1="8" y1="10" x2="8" y2="14" />
              <line x1="16" y1="18" x2="16" y2="22" />
            </svg>
          </span>
        </nav>
      </header>

      <hr />

      <main className="container">
        <div className="theme-block">
          <h2 className="title">Today's Prompt / Theme -</h2>
          <h2 className="theme">
            📚 <em>Book Memory Vault</em>
          </h2>
          <p className="theme-desc">
            Track books <em>read and tag them by mood, genre, or impact.</em>
          </p>
        </div>

        <h2 className="irr">Choose your level</h2>

        <div className="levels">
          {["BEGINNER", "INTERMEDIATE", "ADVANCED"].map(level => (
            <button
              key={level}
              className="my-button"
              onClick={() => handleLevelClick(level)}
            >
              {level}
            </button>
          ))}
        </div>

        <div className="host-wrapper">
          <button className="my-button" onClick={handleHostClick}>
            Host Your Competition
          </button>
        </div>
      </main>

      <footer>
        <p>
          <a href="#">Contact Us</a>
          <a href="#">About Us</a>
          <a href="#">Terms and Conditions</a>
          <span>@code.clash</span>
        </p>
      </footer>
    </div>
  );
}

export default App;
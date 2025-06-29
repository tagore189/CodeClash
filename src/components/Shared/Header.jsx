import { Link } from 'react-router-dom';

export default function Header() {
  return (
    <header>
      <img src="../../assets/codeclash_logo.png" alt="CodeClash" />
      <h1>CODECLASH</h1>
      <nav style={{ marginTop: '10px' }}>
        <Link to="/" style={{ marginRight: '15px', color: '#9e7bbc' }}>Participant</Link>
        <Link to="/host" style={{ color: '#9e7bbc' }}>Host</Link>
      </nav>
    </header>
  );
}
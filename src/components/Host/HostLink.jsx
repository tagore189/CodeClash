// components/Shared/HostLink.jsx
import { Link } from 'react-router-dom';

export default function HostLink() {
  return (
    <Link 
      to="/host"
      style={{
        position: 'fixed',
        top: '10px',
        right: '10px',
        padding: '8px 15px',
        background: '#9e7bbc',
        color: 'white',
        borderRadius: '5px',
        textDecoration: 'none'
      }}
    >
      Host Mode
    </Link>
  );
}
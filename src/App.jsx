// App.jsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import ParticipantPage from './components/Participant/ParticipantPage';
import HostPage from './components/Host/HostPage';
import HostLink from './components/Shared/HostLink';

function App() {
  return (
    <BrowserRouter>
      <HostLink />
      <Routes>
        <Route path="/" element={<ParticipantPage />} />
        <Route path="/host" element={<HostPage />} />
      </Routes>
    </BrowserRouter>
  );
}
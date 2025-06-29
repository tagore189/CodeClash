// components/Host/HostPage.jsx
import Header from '../Shared/Header'
import Footer from '../Shared/Footer'
import LevelSelector from '../Shared/LevelSelector'
import './HostStyles.css'

export default function HostPage() {
  return (
    <div className="host-page">
      <Header />
      <main>
        <h2>Today's Prompt / Theme -</h2>
        <ul>
          <li><strong>. One-Line-A-Day Journal</strong></li>
        </ul>
        <p>A minimalist journal that only allows one sentence per day.</p>
        <h3>Choose your competition level</h3>
        <LevelSelector />
        <div className="host-section">
          <h3>HOST YOUR COMPETITION</h3>
        </div>
      </main>
      <Footer />
    </div>
  )
}
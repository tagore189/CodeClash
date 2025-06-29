export default function ParticipantPage() {
  return (
    <div className="participant-page">
      <Header />
      <main>
        <h1>CODECLASH</h1>
        <h2>Today's Prompt / Theme -</h2>
        <p>📌 <strong>Book Memory Vault</strong></p>
        <p>Track books read and tag them by mood, genre, or impact.</p>
        
        <h3>Choose your level</h3>
        <ul className="levels">
          <li><strong>BEGINNER</strong></li>
          <li><strong>INTERMEDIATE</strong></li>
          <li><strong>ADVANCED</strong></li>
        </ul>
      </main>
      <Footer />
    </div>
  )
}
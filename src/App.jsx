import './App.css'

function App() {
  return (
    <main className="app">
      <nav className="navbar">
        <a href="/" className="logo">
          CINE<span>ROOM</span><i>.</i>
        </a>
        <div className="nav-label">PRIVATE CINEMA EXPERIENCE</div>
        <div className="nav-status">
          <span className="status-dot"></span>
          YOUR PRIVATE SPACE
        </div>
      </nav>

      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow">
            <span></span>
            CINEMA IS BETTER TOGETHER
          </div>

          <h1>
            Same screen.
            <br />
            <span>Different places.</span>
          </h1>

          <p className="hero-description">
            Your own little cinema on the internet.
            Invite your people, press play and enjoy
            the moment together.
          </p>

          <div className="hero-actions">
            <button className="primary-button">
              Create a room <span>↗</span>
            </button>
            <button className="secondary-button">
              Join a room <span>→</span>
            </button>
          </div>

          <div className="hero-note">
            NO ACCOUNTS. NO DISTRACTIONS. JUST MOVIES.
          </div>
        </div>

        <div className="cinema-visual">
          <div className="visual-glow"></div>

          <div className="poster-frame">
            <div className="poster-top">
              <span>PRIVATE SCREENING</span>
              <span>№ 001</span>
            </div>

            <div className="poster-art">
              <div className="poster-circle"></div>
              <div className="poster-line"></div>
              <div className="poster-title">
                THE<br />
                NIGHT<br />
                IS OURS<span>.</span>
              </div>
            </div>

            <div className="poster-bottom">
              <span>EST. 2026</span>
              <span>MADE FOR TOGETHERNESS</span>
            </div>
          </div>

          <div className="floating-label">
            <span className="floating-dot"></span>
            YOUR CINEMA IS WAITING
          </div>
        </div>
      </section>

      <footer className="footer">
        <span>© 2026 CINEROOM</span>
        <span>MADE FOR MOVIE NIGHTS</span>
        <span>ENJOY THE MOMENT ↗</span>
      </footer>
    </main>
  )
}

export default App
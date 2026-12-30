import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <strong>CinePulse</strong> — Independent sample movie-ticket booking application.
          Not affiliated with BookMyShow.
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          <Link to="/">Movies</Link>
          <Link to="/bookings">My Bookings</Link>
          <a href="#help" onClick={(e) => e.preventDefault()}>
            Help &amp; Contact
          </a>
          <a href="#terms" onClick={(e) => e.preventDefault()}>
            Terms
          </a>
          <a href="#privacy" onClick={(e) => e.preventDefault()}>
            Privacy
          </a>
        </nav>
        <div>&copy; {new Date().getFullYear()} CinePulse Demo Project</div>
      </div>
    </footer>
  );
}

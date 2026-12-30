import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Film, MapPin, Search, User, Ticket, LogOut, ChevronDown } from 'lucide-react';
import { useCity } from '../context/CityContext';
import { useAuth } from '../context/AuthContext';

export default function Header() {
  const { cities, selectedCityId, selectCity, searchQuery, setSearchQuery } = useCity();
  const { user, isAuthenticated, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    function handleOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    if (location.pathname !== '/') {
      navigate('/');
    }
  };

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand-link" aria-label="CinePulse Home">
          <span className="brand-badge" aria-hidden="true">
            <Film size={20} />
          </span>
          <span>CinePulse</span>
        </Link>

        <div className="header-search" role="search">
          <label htmlFor="movie-search-input" className="sr-only">
            Search movies by title
          </label>
          <Search size={17} className="search-icon" aria-hidden="true" />
          <input
            id="movie-search-input"
            type="search"
            placeholder="Search movies by title..."
            value={searchQuery}
            onChange={handleSearchChange}
            autoComplete="off"
          />
        </div>

        <div className="header-actions">
          <div className="city-select-wrap">
            <MapPin size={16} color="var(--brand)" aria-hidden="true" />
            <label htmlFor="city-selector" className="sr-only">
              Select your city
            </label>
            <select
              id="city-selector"
              value={selectedCityId || ''}
              onChange={(e) => selectCity(e.target.value)}
            >
              {cities.length === 0 && <option value="">Loading...</option>}
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {isAuthenticated ? (
            <div className="account-menu" ref={menuRef}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((o) => !o)}
              >
                <User size={16} aria-hidden="true" />
                <span>{user.name.split(' ')[0]}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              {menuOpen && (
                <div className="account-dropdown" role="menu">
                  <div className="account-dropdown-header">
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                  <Link
                    to="/bookings"
                    className="dropdown-item"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Ticket size={16} aria-hidden="true" />
                    My Bookings
                  </Link>
                  <button
                    type="button"
                    className="dropdown-item"
                    role="menuitem"
                    onClick={handleLogout}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="btn btn-primary btn-sm">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

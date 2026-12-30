import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Film, RotateCcw, Star } from 'lucide-react';
import { apiRequest } from '../api';
import { useCity } from '../context/CityContext';
import MovieCard from '../components/MovieCard';

export default function HomePage() {
  const { selectedCity, selectedCityId, searchQuery, setSearchQuery } = useCity();
  const [movies, setMovies] = useState([]);
  const [filters, setFilters] = useState({ languages: [], genres: [], formats: [] });
  const [language, setLanguage] = useState('');
  const [genre, setGenre] = useState('');
  const [format, setFormat] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/filters')
      .then((data) => setFilters(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (selectedCityId) params.set('cityId', String(selectedCityId));
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (language) params.set('language', language);
        if (genre) params.set('genre', genre);
        if (format) params.set('format', format);

        const data = await apiRequest(`/movies?${params.toString()}`);
        if (active) setMovies(data.movies || []);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [selectedCityId, searchQuery, language, genre, format]);

  const hasFilters = Boolean(searchQuery.trim() || language || genre || format);
  const featured = !hasFilters && movies.length > 0 ? movies[0] : null;

  const clearFilters = () => {
    setSearchQuery('');
    setLanguage('');
    setGenre('');
    setFormat('');
  };

  return (
    <div className="container">
      {featured && (
        <section className="hero-banner" aria-label="Featured movie">
          <div>
            <span className="hero-eyebrow">Featured in {selectedCity?.name || 'Your City'}</span>
            <h1>{featured.title}</h1>
            <p>{featured.synopsis}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <Link to={`/movies/${featured.id}/shows`} className="btn btn-primary btn-lg">
                Book Tickets
              </Link>
              <Link to={`/movies/${featured.id}`} className="btn btn-secondary">
                View Details
              </Link>
              {featured.rating != null && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
                  <Star size={16} fill="#ffb300" color="#ffb300" aria-hidden="true" />
                  {featured.rating.toFixed(1)}/10
                </span>
              )}
            </div>
          </div>
          <img
            src={featured.posterUrl}
            alt={`${featured.title} featured poster`}
            className="hero-poster"
          />
        </section>
      )}

      <div className="section-header">
        <h2>
          Now Showing{selectedCity ? ` in ${selectedCity.name}` : ''}
        </h2>
        <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {loading ? 'Loading...' : `${movies.length} movie${movies.length === 1 ? '' : 's'}`}
        </span>
      </div>

      <div className="filter-bar" aria-label="Filter movies">
        <label htmlFor="filter-language" className="sr-only">
          Filter by language
        </label>
        <select
          id="filter-language"
          className="filter-select"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
        >
          <option value="">All Languages</option>
          {filters.languages.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        <label htmlFor="filter-genre" className="sr-only">
          Filter by genre
        </label>
        <select
          id="filter-genre"
          className="filter-select"
          value={genre}
          onChange={(e) => setGenre(e.target.value)}
        >
          <option value="">All Genres</option>
          {filters.genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <label htmlFor="filter-format" className="sr-only">
          Filter by format
        </label>
        <select
          id="filter-format"
          className="filter-select"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
        >
          <option value="">All Formats</option>
          {filters.formats.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>

        {hasFilters && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
            <RotateCcw size={14} aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 20 }}>
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="movie-grid" aria-busy="true" aria-label="Loading movies">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="card" style={{ overflow: 'hidden' }}>
              <div className="skeleton" style={{ aspectRatio: '2 / 3', width: '100%' }} />
              <div style={{ padding: 14 }}>
                <div className="skeleton" style={{ height: 18, width: '75%', marginBottom: 8 }} />
                <div className="skeleton" style={{ height: 14, width: '55%' }} />
              </div>
            </div>
          ))}
        </div>
      ) : movies.length === 0 ? (
        <div className="empty-state">
          <Film size={40} color="var(--text-secondary)" aria-hidden="true" />
          <h3>No matching movies found</h3>
          <p>
            {hasFilters
              ? 'Try clearing your search or adjusting the language, genre, or format filters.'
              : `No active movies are currently listed in ${selectedCity?.name || 'this city'}.`}
          </p>
          {hasFilters && (
            <button type="button" className="btn btn-primary" onClick={clearFilters}>
              Show all movies
            </button>
          )}
        </div>
      ) : (
        <div className="movie-grid">
          {movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      )}
    </div>
  );
}

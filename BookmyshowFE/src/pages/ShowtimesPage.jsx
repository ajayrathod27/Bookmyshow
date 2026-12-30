import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, CalendarX } from 'lucide-react';
import { apiRequest, formatCurrency, formatDateChip, formatDuration, formatShowTime } from '../api';
import { useCity } from '../context/CityContext';

export default function ShowtimesPage() {
  const { movieId } = useParams();
  const { selectedCity, selectedCityId } = useCity();
  const navigate = useNavigate();

  const [movie, setMovie] = useState(null);
  const [availableDates, setAvailableDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [theatres, setTheatres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadShows() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (selectedCityId) params.set('cityId', String(selectedCityId));
        if (selectedDate) params.set('date', selectedDate);

        const data = await apiRequest(`/movies/${movieId}/shows?${params.toString()}`);
        if (!active) return;

        setMovie(data.movie);
        const dates = data.availableDates || [];
        setAvailableDates(dates);

        if (dates.length > 0 && (!selectedDate || !dates.includes(selectedDate))) {
          setSelectedDate(dates[0]);
        } else {
          setTheatres(data.theatres || []);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadShows();
    return () => {
      active = false;
    };
  }, [movieId, selectedCityId, selectedDate]);

  return (
    <div className="container">
      <Link to={`/movies/${movieId}`} className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }}>
        <ArrowLeft size={16} aria-hidden="true" />
        Movie details
      </Link>

      {movie && (
        <div className="card card-pad" style={{ marginBottom: 20 }}>
          <h1 style={{ margin: '0 0 6px', fontSize: '1.5rem' }}>{movie.title}</h1>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            {movie.certificate} &middot; {movie.language} &middot; {movie.genre} &middot;{' '}
            {formatDuration(movie.durationMinutes)}
            {selectedCity ? ` · ${selectedCity.name}` : ''}
          </div>
        </div>
      )}

      {availableDates.length > 0 && (
        <div className="date-strip" role="tablist" aria-label="Select show date">
          {availableDates.map((dk) => {
            const chip = formatDateChip(dk);
            const active = dk === selectedDate;
            return (
              <button
                key={dk}
                type="button"
                role="tab"
                aria-selected={active}
                className={`date-chip ${active ? 'active' : ''}`}
                onClick={() => setSelectedDate(dk)}
              >
                <small>{chip.weekday}</small>
                <strong>{chip.day}</strong>
                <small>{chip.month}</small>
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 18 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="theatre-list" aria-busy="true">
          {[1, 2].map((i) => (
            <div key={i} className="card theatre-card">
              <div className="skeleton" style={{ height: 22, width: '40%' }} />
              <div className="skeleton" style={{ height: 42, width: '65%' }} />
            </div>
          ))}
        </div>
      ) : theatres.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 20 }}>
          <CalendarX size={40} color="var(--text-secondary)" aria-hidden="true" />
          <h3>No showtimes available</h3>
          <p>
            There are no active shows for this movie in {selectedCity?.name || 'the selected city'}{' '}
            on this date. Try another date or city.
          </p>
          <Link to="/" className="btn btn-primary">
            Browse other movies
          </Link>
        </div>
      ) : (
        <div className="theatre-list">
          {theatres.map((theatre) => (
            <section key={theatre.theatreId} className="card theatre-card">
              <div className="theatre-head">
                <h3>{theatre.name}</h3>
                <p style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={14} aria-hidden="true" />
                  {theatre.address}, {theatre.cityName}
                </p>
              </div>
              <div className="showtime-grid">
                {theatre.shows.map((show) => (
                  <button
                    key={show.id}
                    type="button"
                    className="showtime-btn"
                    onClick={() => navigate(`/shows/${show.id}/seats`)}
                    aria-label={`${formatShowTime(show.startTime)} ${show.format} at ${theatre.name}, starting from ${formatCurrency(show.startingPrice)}`}
                  >
                    <strong>{formatShowTime(show.startTime)}</strong>
                    <span>
                      {show.format} &middot; from {formatCurrency(show.startingPrice)}
                    </span>
                    <span>
                      {show.availableSeats} seats left
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

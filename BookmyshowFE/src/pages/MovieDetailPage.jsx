import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, Star, Users } from 'lucide-react';
import { apiRequest, formatDuration } from '../api';

export default function MovieDetailPage() {
  const { movieId } = useParams();
  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest(`/movies/${movieId}`)
      .then((data) => {
        if (active) setMovie(data.movie);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [movieId]);

  if (loading) {
    return (
      <div className="container">
        <div className="card detail-hero" aria-busy="true">
          <div className="skeleton" style={{ aspectRatio: '2 / 3', width: '100%' }} />
          <div>
            <div className="skeleton" style={{ height: 34, width: '60%', marginBottom: 14 }} />
            <div className="skeleton" style={{ height: 18, width: '40%', marginBottom: 20 }} />
            <div className="skeleton" style={{ height: 90, width: '100%' }} />
          </div>
        </div>
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="container">
        <div className="empty-state">
          <h3>Movie unavailable</h3>
          <p>{error || 'We could not find this movie.'}</p>
          <Link to="/" className="btn btn-primary">
            Back to movies
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <Link to="/" className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to movies
      </Link>

      <article className="card detail-hero">
        <img src={movie.posterUrl} alt={`${movie.title} poster`} className="detail-poster" />

        <div className="detail-info">
          <h1>{movie.title}</h1>
          <div className="detail-meta">
            {movie.rating != null && (
              <span className="badge badge-warning">
                <Star size={13} fill="currentColor" aria-hidden="true" />
                {movie.rating.toFixed(1)}/10
              </span>
            )}
            <span className="badge badge-neutral">{movie.certificate}</span>
            <span>{movie.language}</span>
            <span>&middot;</span>
            <span>{movie.genre}</span>
            <span>&middot;</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={15} aria-hidden="true" />
              {formatDuration(movie.durationMinutes)}
            </span>
          </div>

          <div className="tag-row" style={{ marginBottom: 20 }}>
            {movie.formats.map((f) => (
              <span key={f} className="tag">
                {f}
              </span>
            ))}
          </div>

          <div className="detail-section">
            <h2>Synopsis</h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: 680 }}>
              {movie.synopsis}
            </p>
          </div>

          {movie.cast?.length > 0 && (
            <div className="detail-section">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Users size={16} aria-hidden="true" />
                Cast
              </h2>
              <div className="tag-row">
                {movie.cast.map((person) => (
                  <span key={person} className="tag">
                    {person}
                  </span>
                ))}
              </div>
            </div>
          )}

          {movie.crew?.length > 0 && (
            <div className="detail-section">
              <h2>Crew</h2>
              <div className="tag-row">
                {movie.crew.map((member) => (
                  <span key={member} className="tag">
                    {member}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: 28, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link to={`/movies/${movie.id}/shows`} className="btn btn-primary btn-lg">
              <Calendar size={18} aria-hidden="true" />
              Book Tickets &amp; View Showtimes
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}

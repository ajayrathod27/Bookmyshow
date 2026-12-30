import { Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDuration } from '../api';

export default function MovieCard({ movie }) {
  return (
    <Link to={`/movies/${movie.id}`} className="movie-card" aria-label={`View details for ${movie.title}`}>
      <div className="movie-poster-wrap">
        <img
          src={movie.posterUrl}
          alt={`${movie.title} poster`}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        {movie.rating != null && (
          <span className="movie-rating-pill" aria-label={`Rating ${movie.rating} out of 10`}>
            <Star size={13} fill="#ffb300" color="#ffb300" aria-hidden="true" />
            {movie.rating.toFixed(1)}/10
          </span>
        )}
      </div>
      <div className="movie-card-body">
        <h3 className="movie-card-title">{movie.title}</h3>
        <div className="movie-card-meta">
          {movie.certificate} &middot; {movie.language} &middot; {formatDuration(movie.durationMinutes)}
        </div>
        <div className="movie-card-meta">{movie.genre}</div>
        <div className="tag-row">
          {movie.formats.map((f) => (
            <span key={f} className="tag">
              {f}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link, useLocation } from 'react-router-dom';
import { ArrowLeft, RefreshCw, AlertCircle } from 'lucide-react';
import { apiRequest, formatCurrency, formatShowDate, formatShowTime } from '../api';
import { useAuth } from '../context/AuthContext';

export default function SeatSelectionPage() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { token, isAuthenticated } = useAuth();

  const [data, setData] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadSeatMap = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/shows/${showId}/seats`, { token });
      setData(res);
      // Drop any selected seats that are no longer available
      const allSeats = (res.rows || []).flatMap((r) => r.seats);
      setSelectedIds((prev) =>
        prev.filter((id) => {
          const seat = allSeats.find((s) => s.showSeatId === id);
          return seat && (seat.status === 'AVAILABLE' || seat.lockedByMe);
        })
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [showId, token]);

  useEffect(() => {
    loadSeatMap();
  }, [loadSeatMap]);

  const maxSeats = data?.pricingConfig?.maxSeatsPerBooking || 10;
  const allSeats = (data?.rows || []).flatMap((r) => r.seats);
  const selectedSeats = allSeats.filter((s) => selectedIds.includes(s.showSeatId));
  const subtotal = selectedSeats.reduce((sum, s) => sum + Number(s.price), 0);
  const feePerTicket = data?.pricingConfig?.convenienceFeePerTicket ?? 30;
  const taxRate = data?.pricingConfig?.taxRate ?? 0.18;
  const estimatedFee = selectedSeats.length * feePerTicket;
  const estimatedTax = Math.round(estimatedFee * taxRate * 100) / 100;
  const estimatedTotal = subtotal + estimatedFee + estimatedTax;

  const toggleSeat = (seat) => {
    if (seat.status === 'BOOKED' || (seat.status === 'LOCKED' && !seat.lockedByMe)) {
      return;
    }
    setError('');
    setSelectedIds((prev) => {
      if (prev.includes(seat.showSeatId)) {
        return prev.filter((id) => id !== seat.showSeatId);
      }
      if (prev.length >= maxSeats) {
        setError(`You can select up to ${maxSeats} seats per booking.`);
        return prev;
      }
      return [...prev, seat.showSeatId];
    });
  };

  const handleProceed = async () => {
    if (selectedIds.length === 0) return;
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest('/bookings', {
        method: 'POST',
        token,
        body: {
          showId: Number(showId),
          showSeatIds: selectedIds,
        },
      });
      navigate(`/checkout/${res.booking.id}`);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) {
        await loadSeatMap();
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="container">
        <div className="card card-pad" aria-busy="true">
          <div className="skeleton" style={{ height: 28, width: '50%', marginBottom: 16 }} />
          <div className="skeleton" style={{ height: 320, width: '100%' }} />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="container">
        <div className="empty-state">
          <h3>Show unavailable</h3>
          <p>{error || 'Could not load the seat layout for this show.'}</p>
          <Link to="/" className="btn btn-primary">
            Back to movies
          </Link>
        </div>
      </div>
    );
  }

  const { show, rows } = data;
  let lastCategory = null;

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <Link to={`/movies/${show.movieId}/shows`} className="btn btn-ghost btn-sm">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to showtimes
        </Link>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadSeatMap} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" />
          Refresh availability
        </button>
      </div>

      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: '1.35rem' }}>{show.movieTitle}</h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {show.theatreName} &middot; {show.screenName} &middot; {formatShowDate(show.startTime)} at{' '}
          <strong>{formatShowTime(show.startTime)}</strong> ({show.format})
        </p>
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 18 }}>
          <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      <div className="seat-layout-grid">
        <section className="card card-pad" aria-label="Seat layout">
          <div className="screen-indicator" aria-hidden="true">
            <div className="screen-bar" />
            <span>Screen This Way</span>
          </div>

          <div className="seat-scroll-area">
            <div className="seat-map">
              {rows.map((row) => {
                const showDivider = row.category !== lastCategory;
                lastCategory = row.category;
                return (
                  <div key={row.rowLabel}>
                    {showDivider && (
                      <div className="seat-category-divider">
                        {row.category} &mdash; {formatCurrency(row.price)}
                      </div>
                    )}
                    <div className="seat-row" role="group" aria-label={`Row ${row.rowLabel}, ${row.category}`}>
                      <span className="seat-row-label" aria-hidden="true">
                        {row.rowLabel}
                      </span>
                      <div className="seat-row-tiles">
                        {row.seats.map((seat) => {
                          const isSelected = selectedIds.includes(seat.showSeatId);
                          const isBooked = seat.status === 'BOOKED';
                          const isHeld = seat.status === 'LOCKED' && !seat.lockedByMe;
                          const disabled = isBooked || isHeld;
                          const statusClass = isSelected
                            ? 'selected'
                            : isBooked
                            ? 'booked'
                            : isHeld
                            ? 'locked'
                            : '';
                          const statusText = isSelected
                            ? 'selected'
                            : isBooked
                            ? 'booked'
                            : isHeld
                            ? 'temporarily held'
                            : 'available';
                          const symbol = isSelected ? '✓' : isBooked ? '×' : isHeld ? '!' : '';

                          return (
                            <button
                              key={seat.showSeatId}
                              type="button"
                              disabled={disabled}
                              aria-pressed={isSelected}
                              aria-label={`Seat ${seat.label}, ${seat.category}, ${formatCurrency(seat.price)}, ${statusText}`}
                              title={`${seat.label} (${statusText}) - ${formatCurrency(seat.price)}`}
                              className={`seat-tile ${statusClass}`}
                              onClick={() => toggleSeat(seat)}
                            >
                              <span>{seat.seatNumber}</span>
                              {symbol && (
                                <span className="seat-symbol" aria-hidden="true">
                                  {symbol}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <span className="seat-row-label" aria-hidden="true">
                        {row.rowLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="seat-legend" aria-label="Seat status legend">
            <span className="legend-item">
              <span className="legend-swatch available" aria-hidden="true" />
              Available
            </span>
            <span className="legend-item">
              <span className="legend-swatch selected" aria-hidden="true">✓</span>
              Selected
            </span>
            <span className="legend-item">
              <span className="legend-swatch locked" aria-hidden="true">!</span>
              Temporarily Held
            </span>
            <span className="legend-item">
              <span className="legend-swatch booked" aria-hidden="true">×</span>
              Booked
            </span>
          </div>
        </section>

        <aside className="card card-pad sticky-summary" aria-label="Selected seats summary">
          <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>Booking Summary</h2>

          {selectedSeats.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Select one or more available seats from the seat map to see your live price summary.
            </p>
          ) : (
            <>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Selected Seats ({selectedSeats.length})
                </div>
                <div className="tag-row">
                  {selectedSeats.map((s) => (
                    <span key={s.showSeatId} className="badge badge-danger">
                      {s.label} ({formatCurrency(s.price)})
                    </span>
                  ))}
                </div>
              </div>

              <div className="summary-row">
                <span>Ticket subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="summary-row">
                <span>Est. convenience fee</span>
                <span>{formatCurrency(estimatedFee)}</span>
              </div>
              <div className="summary-row">
                <span>Est. GST ({Math.round(taxRate * 100)}%)</span>
                <span>{formatCurrency(estimatedTax)}</span>
              </div>
              <div className="summary-row total">
                <span>Estimated total</span>
                <span>{formatCurrency(estimatedTotal)}</span>
              </div>
            </>
          )}

          <button
            type="button"
            className="btn btn-primary btn-lg btn-block"
            style={{ marginTop: 16 }}
            disabled={selectedSeats.length === 0 || submitting}
            onClick={handleProceed}
          >
            {submitting
              ? 'Locking seats...'
              : isAuthenticated
              ? 'Continue to Checkout'
              : 'Sign in & Continue'}
          </button>

          <p style={{ margin: '10px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
            Seats are temporarily locked on the server for {data.pricingConfig.seatLockMinutes} minutes during checkout.
          </p>
        </aside>
      </div>
    </div>
  );
}

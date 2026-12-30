import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ticket, Ban, AlertCircle } from 'lucide-react';
import { apiRequest, formatCurrency, formatShowDate, formatShowTime } from '../api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import ConfirmModal from '../components/ConfirmModal';

export default function MyBookingsPage() {
  const { token, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/bookings', { token });
      setBookings(res.bookings || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: '/bookings' }, replace: true });
      return;
    }
    loadBookings();
  }, [isAuthenticated, navigate, loadBookings]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setError('');
    try {
      await apiRequest(`/bookings/${cancelTarget.id}/cancel`, {
        method: 'POST',
        token,
      });
      setCancelTarget(null);
      await loadBookings();
    } catch (err) {
      setError(err.message);
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const now = new Date();
  const upcoming = bookings.filter((b) => new Date(b.show.startTime) >= now && b.status !== 'CANCELLED' && b.status !== 'EXPIRED');
  const past = bookings.filter((b) => !upcoming.includes(b));

  const renderCard = (b) => (
    <article key={b.id} className="card booking-card">
      <div className="booking-card-info">
        <img src={b.show.posterUrl} alt="" className="booking-thumb" />
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 6 }}>
            <StatusBadge status={b.status} />
            {b.refund && <StatusBadge status={b.refund.status} />}
            {b.bookingReference && <span className="ticket-ref" style={{ fontSize: '0.78rem' }}>{b.bookingReference}</span>}
          </div>
          <h3 style={{ margin: '0 0 4px', fontSize: '1.1rem' }}>{b.show.movieTitle}</h3>
          <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            {b.show.theatreName} &middot; {b.show.screenName}
          </div>
          <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            {formatShowDate(b.show.startTime)} at {formatShowTime(b.show.startTime)} ({b.show.format})
          </div>
          <div style={{ fontSize: '0.88rem', marginTop: 4 }}>
            <strong>Seats:</strong> {b.seats.map((s) => s.label).join(', ')} &middot;{' '}
            <strong>Total:</strong> {formatCurrency(b.totalAmount)}
          </div>
          {b.refund && b.refund.amount > 0 && (
            <div style={{ fontSize: '0.84rem', color: 'var(--info)', marginTop: 4 }}>
              Refund amount: <strong>{formatCurrency(b.refund.amount)}</strong>
            </div>
          )}
        </div>
      </div>

      <div className="booking-actions">
        {b.status === 'CONFIRMED' && (
          <Link to={`/tickets/${b.id}`} className="btn btn-primary btn-sm">
            <Ticket size={15} aria-hidden="true" />
            Open Ticket
          </Link>
        )}
        {b.status === 'PENDING' && (
          <Link to={`/checkout/${b.id}`} className="btn btn-primary btn-sm">
            Complete Payment
          </Link>
        )}
        {b.status === 'CONFIRMED' && b.cancellation?.eligible && (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setCancelTarget(b)}
          >
            <Ban size={15} aria-hidden="true" />
            Cancel Booking
          </button>
        )}
        {b.status === 'CONFIRMED' && !b.cancellation?.eligible && (
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            {b.cancellation?.reason}
          </span>
        )}
      </div>
    </article>
  );

  return (
    <div className="container">
      <div className="section-header">
        <h1>My Bookings</h1>
        <Link to="/" className="btn btn-secondary btn-sm">
          Browse Movies
        </Link>
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 18 }}>
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="booking-list" aria-busy="true">
          {[1, 2].map((i) => (
            <div key={i} className="card card-pad">
              <div className="skeleton" style={{ height: 84, width: '100%' }} />
            </div>
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="empty-state">
          <Ticket size={40} color="var(--text-secondary)" aria-hidden="true" />
          <h3>No bookings yet</h3>
          <p>When you book movie tickets, they will appear here with your QR code and details.</p>
          <Link to="/" className="btn btn-primary">
            Explore Movies
          </Link>
        </div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>Upcoming &amp; Active</h2>
              <div className="booking-list">{upcoming.map(renderCard)}</div>
            </section>
          )}
          {past.length > 0 && (
            <section>
              <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>Past, Failed &amp; Cancelled</h2>
              <div className="booking-list">{past.map(renderCard)}</div>
            </section>
          )}
        </>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel this booking?"
        confirmLabel="Yes, cancel booking"
        cancelLabel="Keep ticket"
        confirmVariant="btn-danger"
        busy={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      >
        {cancelTarget && (
          <div style={{ fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
            <p style={{ marginTop: 0 }}>
              You are about to cancel <strong>{cancelTarget.show.movieTitle}</strong> (
              {cancelTarget.seats.map((s) => s.label).join(', ')}).
            </p>
            <div className="alert alert-info" style={{ marginBottom: 10 }}>
              <span>{cancelTarget.cancellation?.policySummary}</span>
            </div>
            <p style={{ color: 'var(--text)', fontWeight: 600, marginBottom: 0 }}>
              Estimated refund: {formatCurrency(cancelTarget.cancellation?.refundAmount)}
            </p>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}

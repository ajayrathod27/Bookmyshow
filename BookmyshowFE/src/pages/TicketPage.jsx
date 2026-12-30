import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Ticket, Home, AlertCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiRequest, formatCurrency, formatShowDate, formatShowTime } from '../api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';

export default function TicketPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { token, isAuthenticated } = useAuth();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/tickets/${bookingId}` }, replace: true });
      return;
    }
    let active = true;
    setLoading(true);
    apiRequest(`/bookings/${bookingId}`, { token })
      .then((res) => {
        if (active) setBooking(res.booking);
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
  }, [bookingId, isAuthenticated, token, navigate]);

  if (loading) {
    return (
      <div className="container">
        <div className="card card-pad ticket-card" aria-busy="true">
          <div className="skeleton" style={{ height: 220, width: '100%' }} />
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="container">
        <div className="empty-state">
          <AlertCircle size={38} color="var(--danger)" aria-hidden="true" />
          <h3>Ticket unavailable</h3>
          <p>{error || 'We could not load this ticket.'}</p>
          <Link to="/bookings" className="btn btn-primary">
            View My Bookings
          </Link>
        </div>
      </div>
    );
  }

  const isConfirmed = booking.status === 'CONFIRMED' && Boolean(booking.qrPayload);

  return (
    <div className="container">
      <div className="card ticket-card">
        <div
          className="ticket-header"
          style={
            isConfirmed
              ? undefined
              : { background: 'var(--warning-soft)', color: 'var(--warning)', borderBottomColor: '#f5d3a7' }
          }
        >
          {isConfirmed ? (
            <CheckCircle2 size={28} aria-hidden="true" />
          ) : (
            <AlertCircle size={28} aria-hidden="true" />
          )}
          <div>
            <h1 style={{ margin: 0, fontSize: '1.25rem' }}>
              {isConfirmed ? 'Booking Confirmed!' : `Booking Status: ${booking.status}`}
            </h1>
            <span style={{ fontSize: '0.86rem' }}>
              {isConfirmed
                ? 'Show this digital ticket at the cinema entrance.'
                : 'A QR ticket is only issued for confirmed bookings.'}
            </span>
          </div>
        </div>

        <div className="ticket-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <StatusBadge status={booking.status} />
              {booking.bookingReference && (
                <span className="ticket-ref" aria-label={`Booking reference ${booking.bookingReference}`}>
                  {booking.bookingReference}
                </span>
              )}
            </div>

            <h2 style={{ margin: '4px 0 0', fontSize: '1.4rem' }}>{booking.show.movieTitle}</h2>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              {booking.show.certificate} &middot; {booking.show.language} &middot; {booking.show.format}
            </div>

            <div style={{ fontSize: '0.94rem' }}>
              <div>
                <strong>Theatre:</strong> {booking.show.theatreName} ({booking.show.screenName})
              </div>
              <div>
                <strong>Address:</strong> {booking.show.theatreAddress}, {booking.show.cityName}
              </div>
              <div>
                <strong>Date &amp; Time:</strong> {formatShowDate(booking.show.startTime)} at{' '}
                {formatShowTime(booking.show.startTime)}
              </div>
              <div>
                <strong>Seats:</strong> {booking.seats.map((s) => s.label).join(', ')}
              </div>
              <div>
                <strong>Total Paid:</strong> {formatCurrency(booking.totalAmount)}
              </div>
            </div>

            {booking.refund && (
              <div className="alert alert-info" style={{ marginTop: 6 }}>
                <span>
                  Refund status: <strong>{booking.refund.status}</strong> ({formatCurrency(booking.refund.amount)})
                </span>
              </div>
            )}
          </div>

          {isConfirmed && (
            <div className="qr-panel">
              <QRCodeSVG
                value={booking.qrPayload}
                size={148}
                level="M"
                title={`QR Code for booking ${booking.bookingReference}`}
              />
              <span>Scan at entrance</span>
            </div>
          )}
        </div>

        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            justifyContent: 'space-between',
          }}
        >
          <Link to="/bookings" className="btn btn-secondary">
            <Ticket size={16} aria-hidden="true" />
            My Bookings
          </Link>
          <Link to="/" className="btn btn-primary">
            <Home size={16} aria-hidden="true" />
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}

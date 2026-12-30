import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  CreditCard,
  Smartphone,
  Building2,
  Wallet,
  Clock,
  Tag,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, formatCurrency, formatShowDate, formatShowTime } from '../api';
import { useAuth } from '../context/AuthContext';

const PAYMENT_METHODS = [
  { id: 'UPI', label: 'UPI', icon: Smartphone },
  { id: 'CARD', label: 'Credit / Debit Card', icon: CreditCard },
  { id: 'NET_BANKING', label: 'Net Banking', icon: Building2 },
  { id: 'WALLET', label: 'Wallet', icon: Wallet },
];

function makeIdempotencyKey(bookingId) {
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `cp-pay-${bookingId}-${rand}`;
}

export default function CheckoutPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { token, isAuthenticated } = useAuth();

  const [booking, setBooking] = useState(null);
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState({ type: '', text: '' });
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [simulateOutcome, setSimulateOutcome] = useState('SUCCESS');
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [couponBusy, setCouponBusy] = useState(false);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(null);
  const idempotencyRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/checkout/${bookingId}` }, replace: true });
      return;
    }

    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [bRes, cRes] = await Promise.all([
          apiRequest(`/bookings/${bookingId}`, { token }),
          apiRequest('/coupons/available').catch(() => ({ coupons: [] })),
        ]);
        if (!active) return;
        setBooking(bRes.booking);
        setCouponInput(bRes.booking.couponCode || '');
        setAvailableCoupons(cRes.coupons || []);
        if (bRes.booking.status === 'CONFIRMED') {
          navigate(`/tickets/${bRes.booking.id}`, { replace: true });
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [bookingId, isAuthenticated, token, navigate]);

  useEffect(() => {
    if (!booking?.lockExpiry || booking.status !== 'PENDING') return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(booking.lockExpiry).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [booking]);

  const applyCoupon = async (code) => {
    setCouponBusy(true);
    setCouponMsg({ type: '', text: '' });
    try {
      const res = await apiRequest(`/bookings/${booking.id}/coupon`, {
        method: 'PATCH',
        token,
        body: { couponCode: code || null },
      });
      setBooking(res.booking);
      setCouponInput(res.booking.couponCode || '');
      if (code) {
        setCouponMsg({
          type: 'success',
          text: `Coupon ${res.booking.couponCode} applied! You saved ${formatCurrency(res.booking.discountAmount)}.`,
        });
      } else {
        setCouponMsg({ type: 'info', text: 'Coupon removed.' });
      }
    } catch (err) {
      setCouponMsg({ type: 'error', text: err.message });
    } finally {
      setCouponBusy(false);
    }
  };

  const handlePay = async () => {
    if (!booking || paying || booking.status !== 'PENDING') return;
    setPaying(true);
    setError('');
    if (!idempotencyRef.current) {
      idempotencyRef.current = makeIdempotencyKey(booking.id);
    }

    try {
      const res = await apiRequest('/payments/process', {
        method: 'POST',
        token,
        body: {
          bookingId: booking.id,
          paymentMethod,
          idempotencyKey: idempotencyRef.current,
          simulateOutcome,
        },
      });
      setBooking(res.booking);
      if (res.paymentStatus === 'SUCCESS' && res.booking.status === 'CONFIRMED') {
        navigate(`/tickets/${res.booking.id}`, { replace: true });
      } else if (res.paymentStatus === 'FAILED') {
        idempotencyRef.current = null;
        setError('Payment failed in sandbox. Your held seats have been released so you can retry.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPaying(false);
    }
  };

  const formatTimer = (sec) => {
    if (sec == null) return '';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="container">
        <div className="card card-pad" aria-busy="true">
          <div className="skeleton" style={{ height: 28, width: '40%', marginBottom: 16 }} />
          <div className="skeleton" style={{ height: 220, width: '100%' }} />
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="container">
        <div className="empty-state">
          <h3>Booking unavailable</h3>
          <p>{error || 'We could not load this checkout session.'}</p>
          <Link to="/" className="btn btn-primary">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const isExpired = booking.status === 'EXPIRED' || (booking.status === 'PENDING' && secondsLeft === 0);
  const isFailed = booking.status === 'FAILED';

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Checkout &amp; Payment</h1>
        {booking.status === 'PENDING' && secondsLeft != null && (
          <span className={`badge ${secondsLeft < 60 ? 'badge-danger' : 'badge-warning'}`}>
            <Clock size={14} aria-hidden="true" />
            Seats held for {formatTimer(secondsLeft)}
          </span>
        )}
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 18 }}>
          <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {(isExpired || isFailed) && (
        <div className="card card-pad" style={{ marginBottom: 20 }}>
          <h2 style={{ marginTop: 0 }}>
            {isFailed ? 'Payment was not completed' : 'Seat hold expired'}
          </h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            {isFailed
              ? 'No confirmed ticket was generated and the selected seats have been released.'
              : 'Your temporary seat hold timed out before payment completed.'}
          </p>
          <Link to={`/shows/${booking.showId}/seats`} className="btn btn-primary">
            Select seats again
          </Link>
        </div>
      )}

      {booking.status === 'PENDING' && !isExpired && (
        <div className="checkout-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Coupon Section */}
            <section className="card card-pad">
              <h2 style={{ margin: '0 0 12px', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Tag size={18} aria-hidden="true" />
                Apply Coupon (Optional)
              </h2>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <label htmlFor="coupon-input" className="sr-only">
                  Coupon code
                </label>
                <input
                  id="coupon-input"
                  type="text"
                  className="form-input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="Enter coupon code (e.g. WELCOME100)"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={couponBusy || !couponInput.trim()}
                  onClick={() => applyCoupon(couponInput.trim())}
                >
                  {couponBusy ? 'Applying...' : 'Apply'}
                </button>
                {booking.couponCode && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={couponBusy}
                    onClick={() => applyCoupon(null)}
                  >
                    Remove
                  </button>
                )}
              </div>

              {couponMsg.text && (
                <p
                  role="status"
                  style={{
                    margin: '8px 0 0',
                    fontSize: '0.84rem',
                    color:
                      couponMsg.type === 'error'
                        ? 'var(--danger)'
                        : couponMsg.type === 'success'
                        ? 'var(--success)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {couponMsg.text}
                </p>
              )}

              {availableCoupons.length > 0 && (
                <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {availableCoupons.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => applyCoupon(c.code)}
                      disabled={couponBusy}
                    >
                      {c.code} — {c.description}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Payment Method */}
            <section className="card card-pad">
              <h2 style={{ margin: '0 0 6px', fontSize: '1.1rem' }}>Payment Method</h2>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Clearly labelled <strong>Payment Sandbox</strong> — no real money is charged.
              </p>

              <div className="payment-method-grid" role="radiogroup" aria-label="Choose payment method">
                {PAYMENT_METHODS.map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`payment-option ${active ? 'active' : ''}`}
                      onClick={() => setPaymentMethod(m.id)}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                <label htmlFor="sandbox-outcome" style={{ fontWeight: 600, fontSize: '0.88rem', display: 'block', marginBottom: 6 }}>
                  Sandbox Outcome Simulation
                </label>
                <select
                  id="sandbox-outcome"
                  className="form-input"
                  style={{ maxWidth: 280 }}
                  value={simulateOutcome}
                  onChange={(e) => setSimulateOutcome(e.target.value)}
                >
                  <option value="SUCCESS">Simulate Successful Payment</option>
                  <option value="FAILED">Simulate Failed Payment</option>
                </select>
              </div>
            </section>
          </div>

          {/* Summary Sidebar */}
          <aside className="card card-pad sticky-summary" aria-label="Order summary">
            <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>{booking.show.movieTitle}</h2>
            <p style={{ margin: '0 0 4px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              {booking.show.theatreName} &middot; {booking.show.screenName}
            </p>
            <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              {formatShowDate(booking.show.startTime)} at {formatShowTime(booking.show.startTime)} ({booking.show.format})
            </p>

            <div className="tag-row" style={{ marginBottom: 14 }}>
              {booking.seats.map((s) => (
                <span key={s.showSeatId} className="tag">
                  {s.label} ({s.category})
                </span>
              ))}
            </div>

            <div className="summary-row">
              <span>Tickets ({booking.seats.length})</span>
              <span>{formatCurrency(booking.subtotal)}</span>
            </div>
            <div className="summary-row">
              <span>Convenience fee</span>
              <span>{formatCurrency(booking.convenienceFee)}</span>
            </div>
            <div className="summary-row">
              <span>Taxes (GST)</span>
              <span>{formatCurrency(booking.taxAmount)}</span>
            </div>
            {booking.discountAmount > 0 && (
              <div className="summary-row discount">
                <span>Coupon discount ({booking.couponCode})</span>
                <span>-{formatCurrency(booking.discountAmount)}</span>
              </div>
            )}
            <div className="summary-row total">
              <span>Payable total</span>
              <span>{formatCurrency(booking.totalAmount)}</span>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              style={{ marginTop: 16 }}
              disabled={paying}
              onClick={handlePay}
            >
              {paying ? 'Verifying payment...' : `Pay ${formatCurrency(booking.totalAmount)}`}
            </button>

            <p style={{ margin: '10px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <ShieldCheck size={14} aria-hidden="true" />
              Protected with idempotency verification
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

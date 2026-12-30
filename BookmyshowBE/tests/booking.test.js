process.env.NODE_ENV = 'test';

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Database } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seedData.js';
import { createApp } from '../src/app.js';

let db;
let server;
let baseUrl;
let tokenA;
let tokenB;
let futureShowId;
let availableSeatIds = [];

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  db = await Database.open(':memory:');
  await seedDatabase(db);
  const app = createApp(db);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api`;

  // Pick a future show at least 24 hours away so cancellation policy tests are deterministic
  const farFuture = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const show = await db.get(
    `SELECT id FROM shows WHERE start_time > ? ORDER BY start_time ASC LIMIT 1`,
    [farFuture]
  );
  futureShowId = show.id;
});

after(async () => {
  server?.close();
  await db?.close();
});

describe('CinePulse API End-to-End Business Rules', () => {
  it('registers two users and hashes passwords securely', async () => {
    const resA = await api('/auth/register', {
      method: 'POST',
      body: {
        name: 'User Alpha',
        email: 'alpha@example.com',
        phone: '9876500001',
        password: 'Password@123',
      },
    });
    assert.equal(resA.status, 201);
    assert.ok(resA.data.token);
    tokenA = resA.data.token;

    const stored = await db.get('SELECT password_hash FROM users WHERE email = ?', ['alpha@example.com']);
    assert.notEqual(stored.password_hash, 'Password@123');
    assert.ok(stored.password_hash.includes(':'));

    const resB = await api('/auth/register', {
      method: 'POST',
      body: {
        name: 'User Beta',
        email: 'beta@example.com',
        phone: '9876500002',
        password: 'Password@123',
      },
    });
    assert.equal(resB.status, 201);
    tokenB = resB.data.token;
  });

  it('lists cities, movies, and supports title search', async () => {
    const citiesRes = await api('/cities');
    assert.equal(citiesRes.status, 200);
    assert.ok(citiesRes.data.cities.length >= 4);

    const searchRes = await api('/movies?q=Orbit');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.data.movies.length, 1);
    assert.equal(searchRes.data.movies[0].title, 'Orbit Nine');

    const emptyRes = await api('/movies?q=NonExistentMovieXYZ');
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyRes.data.movies.length, 0);
  });

  it('validates active, expired, and ineligible coupons', async () => {
    const valid = await api('/coupons/validate', {
      method: 'POST',
      body: { code: 'WELCOME100', subtotal: 500, showId: futureShowId },
    });
    assert.equal(valid.status, 200);
    assert.equal(valid.data.discount, 100);

    const expired = await api('/coupons/validate', {
      method: 'POST',
      body: { code: 'EXPIRED50', subtotal: 500, showId: futureShowId },
    });
    assert.equal(expired.status, 400);
    assert.equal(expired.data.valid, false);

    const lowSubtotal = await api('/coupons/validate', {
      method: 'POST',
      body: { code: 'WELCOME100', subtotal: 100, showId: futureShowId },
    });
    assert.equal(lowSubtotal.status, 400);
  });

  it('prevents double-booking when seats are locked by another user', async () => {
    const seatMap = await api(`/shows/${futureShowId}/seats`);
    assert.equal(seatMap.status, 200);
    const flatSeats = seatMap.data.rows.flatMap((r) => r.seats);
    availableSeatIds = flatSeats.filter((s) => s.status === 'AVAILABLE').slice(0, 4).map((s) => s.showSeatId);
    assert.equal(availableSeatIds.length, 4);

    // User A locks seat 0 and seat 1
    const bookingA = await api('/bookings', {
      method: 'POST',
      token: tokenA,
      body: {
        showId: futureShowId,
        showSeatIds: [availableSeatIds[0], availableSeatIds[1]],
        couponCode: 'CINE20',
      },
    });
    assert.equal(bookingA.status, 201);
    assert.equal(bookingA.data.booking.status, 'PENDING');
    assert.equal(bookingA.data.booking.qrPayload, null);
    assert.ok(bookingA.data.booking.discountAmount > 0);

    // User B tries to lock seat 0 — must be rejected with 409 Conflict
    const conflict = await api('/bookings', {
      method: 'POST',
      token: tokenB,
      body: {
        showId: futureShowId,
        showSeatIds: [availableSeatIds[0]],
      },
    });
    assert.equal(conflict.status, 409);
    assert.ok(conflict.data.conflictSeats.length === 1);

    // User B cannot view User A's booking
    const unauth = await api(`/bookings/${bookingA.data.booking.id}`, { token: tokenB });
    assert.equal(unauth.status, 403);

    // Confirm User A's booking with idempotency key
    const idemKey = 'idem-confirm-test-0001';
    const pay1 = await api('/payments/process', {
      method: 'POST',
      token: tokenA,
      body: {
        bookingId: bookingA.data.booking.id,
        paymentMethod: 'UPI',
        idempotencyKey: idemKey,
        simulateOutcome: 'SUCCESS',
      },
    });
    assert.equal(pay1.status, 200);
    assert.equal(pay1.data.paymentStatus, 'SUCCESS');
    assert.equal(pay1.data.booking.status, 'CONFIRMED');
    assert.ok(pay1.data.booking.bookingReference);
    assert.ok(pay1.data.booking.qrPayload);

    // Duplicate webhook/request with same idempotency key must NOT duplicate booking/payment
    const pay2 = await api('/payments/process', {
      method: 'POST',
      token: tokenA,
      body: {
        bookingId: bookingA.data.booking.id,
        paymentMethod: 'UPI',
        idempotencyKey: idemKey,
        simulateOutcome: 'SUCCESS',
      },
    });
    assert.equal(pay2.status, 200);
    assert.equal(pay2.data.duplicate, true);
    assert.equal(pay2.data.booking.bookingReference, pay1.data.booking.bookingReference);

    const paymentRows = await db.all('SELECT id FROM payments WHERE booking_id = ?', [bookingA.data.booking.id]);
    assert.equal(paymentRows.length, 1);

    // Cancel User A's booking (show is >24h away, so eligible)
    const cancelRes = await api(`/bookings/${bookingA.data.booking.id}/cancel`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.booking.status, 'CANCELLED');
    assert.equal(cancelRes.data.booking.refund.status, 'INITIATED');
    assert.ok(cancelRes.data.booking.refund.amount > 0);
  });

  it('releases seats when payment fails', async () => {
    const bookingB = await api('/bookings', {
      method: 'POST',
      token: tokenB,
      body: {
        showId: futureShowId,
        showSeatIds: [availableSeatIds[2]],
      },
    });
    assert.equal(bookingB.status, 201);

    const failPay = await api('/payments/process', {
      method: 'POST',
      token: tokenB,
      body: {
        bookingId: bookingB.data.booking.id,
        paymentMethod: 'CARD',
        idempotencyKey: 'idem-fail-test-0002',
        simulateOutcome: 'FAILED',
      },
    });
    assert.equal(failPay.status, 200);
    assert.equal(failPay.data.paymentStatus, 'FAILED');
    assert.equal(failPay.data.booking.status, 'FAILED');
    assert.equal(failPay.data.booking.qrPayload, null);

    // Seat should be AVAILABLE again
    const seatRow = await db.get('SELECT status FROM show_seats WHERE id = ?', [availableSeatIds[2]]);
    assert.equal(seatRow.status, 'AVAILABLE');
  });

  it('rejects cancellation for shows inside the cancellation window', async () => {
    // Create a booking for a show 30 minutes from now
    const soonIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const movie = await db.get('SELECT id FROM movies LIMIT 1');
    const screen = await db.get('SELECT id FROM screens LIMIT 1');
    const seat = await db.get('SELECT id FROM seats WHERE screen_id = ? LIMIT 1', [screen.id]);

    const showRes = await db.run(
      `INSERT INTO shows (movie_id, screen_id, start_time, format, language, base_price, status)
       VALUES (?, ?, ?, '2D', 'Hindi', 200, 'ACTIVE')`,
      [movie.id, screen.id, soonIso]
    );
    const showSeatRes = await db.run(
      `INSERT INTO show_seats (show_id, seat_id, price, status) VALUES (?, ?, 200, 'AVAILABLE')`,
      [showRes.lastInsertRowid, seat.id]
    );

    const booking = await api('/bookings', {
      method: 'POST',
      token: tokenA,
      body: { showId: showRes.lastInsertRowid, showSeatIds: [showSeatRes.lastInsertRowid] },
    });
    assert.equal(booking.status, 201);

    await api('/payments/process', {
      method: 'POST',
      token: tokenA,
      body: {
        bookingId: booking.data.booking.id,
        paymentMethod: 'WALLET',
        idempotencyKey: 'idem-soon-test-0003',
        simulateOutcome: 'SUCCESS',
      },
    });

    const cancelAttempt = await api(`/bookings/${booking.data.booking.id}/cancel`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(cancelAttempt.status, 400);
    assert.match(cancelAttempt.data.error, /hour/i);
  });
});

import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { bookingLimiter } from '../middleware/rateLimits.js';
import { releaseExpiredLocks } from '../db/database.js';
import { calculatePriceBreakdown, calculateCancellationPolicy } from '../utils/pricing.js';
import { logAudit } from '../utils/audit.js';
import { config } from '../config.js';

const router = Router();

const createBookingSchema = z.object({
  showId: z.number().int().positive(),
  showSeatIds: z
    .array(z.number().int().positive())
    .min(1, 'Please select at least one seat.')
    .max(config.maxSeatsPerBooking, `You can book up to ${config.maxSeatsPerBooking} seats at a time.`),
  couponCode: z.string().trim().max(40).optional().nullable(),
});

async function buildBookingDetail(db, bookingId) {
  const booking = await db.get(
    `SELECT
       b.*,
       s.start_time AS show_start_time,
       s.format AS show_format,
       s.language AS show_language,
       m.id AS movie_id,
       m.title AS movie_title,
       m.certificate AS movie_certificate,
       m.duration_minutes AS movie_duration_minutes,
       m.poster_url AS movie_poster_url,
       sc.name AS screen_name,
       t.name AS theatre_name,
       t.address AS theatre_address,
       c.name AS city_name,
       p.provider_reference AS payment_reference,
       p.payment_method,
       p.status AS payment_status,
       p.failure_reason AS payment_failure_reason,
       r.amount AS refund_amount,
       r.status AS refund_status,
       r.reason AS refund_reason
     FROM bookings b
     JOIN shows s ON s.id = b.show_id
     JOIN movies m ON m.id = s.movie_id
     JOIN screens sc ON sc.id = s.screen_id
     JOIN theatres t ON t.id = sc.theatre_id
     JOIN cities c ON c.id = t.city_id
     LEFT JOIN payments p ON p.id = (
       SELECT id FROM payments WHERE booking_id = b.id ORDER BY id DESC LIMIT 1
     )
     LEFT JOIN refunds r ON r.booking_id = b.id
     WHERE b.id = ?`,
    [bookingId]
  );

  if (!booking) return null;

  const seats = await db.all(
    `SELECT
       bs.show_seat_id,
       bs.price,
       st.row_label,
       st.seat_number,
       st.category
     FROM booking_seats bs
     JOIN show_seats ss ON ss.id = bs.show_seat_id
     JOIN seats st ON st.id = ss.seat_id
     WHERE bs.booking_id = ?
     ORDER BY st.row_label ASC, st.seat_number ASC`,
    [bookingId]
  );

  const cancellation = calculateCancellationPolicy({
    booking,
    showStartTime: booking.show_start_time,
  });

  // Never expose QR payload unless booking is CONFIRMED
  const qrPayload =
    booking.status === 'CONFIRMED' && booking.booking_reference
      ? JSON.stringify({
          ref: booking.booking_reference,
          movie: booking.movie_title,
          theatre: booking.theatre_name,
          screen: booking.screen_name,
          showTime: booking.show_start_time,
          seats: seats.map((s) => `${s.row_label}${s.seat_number}`),
        })
      : null;

  return {
    id: booking.id,
    userId: booking.user_id,
    showId: booking.show_id,
    bookingReference: booking.booking_reference,
    status: booking.status,
    subtotal: booking.subtotal,
    convenienceFee: booking.convenience_fee,
    taxAmount: booking.tax_amount,
    discountAmount: booking.discount_amount,
    couponCode: booking.coupon_code,
    totalAmount: booking.total_amount,
    lockExpiry: booking.lock_expiry,
    createdAt: booking.created_at,
    updatedAt: booking.updated_at,
    show: {
      id: booking.show_id,
      startTime: booking.show_start_time,
      format: booking.show_format,
      language: booking.show_language,
      movieId: booking.movie_id,
      movieTitle: booking.movie_title,
      certificate: booking.movie_certificate,
      durationMinutes: booking.movie_duration_minutes,
      posterUrl: booking.movie_poster_url,
      screenName: booking.screen_name,
      theatreName: booking.theatre_name,
      theatreAddress: booking.theatre_address,
      cityName: booking.city_name,
    },
    seats: seats.map((s) => ({
      showSeatId: s.show_seat_id,
      label: `${s.row_label}${s.seat_number}`,
      rowLabel: s.row_label,
      seatNumber: s.seat_number,
      category: s.category,
      price: s.price,
    })),
    payment: booking.payment_status
      ? {
          reference: booking.payment_reference,
          method: booking.payment_method,
          status: booking.payment_status,
          failureReason: booking.payment_failure_reason,
        }
      : null,
    refund: booking.refund_status
      ? {
          amount: booking.refund_amount,
          status: booking.refund_status,
          reason: booking.refund_reason,
        }
      : null,
    cancellation,
    qrPayload,
  };
}

// POST /api/bookings — Revalidate, atomically lock seats, calculate server-side price, create PENDING booking
router.post('/', requireAuth, bookingLimiter, async (req, res, next) => {
  try {
    const data = createBookingSchema.parse(req.body);
    const uniqueSeatIds = [...new Set(data.showSeatIds)];
    if (uniqueSeatIds.length !== data.showSeatIds.length) {
      return res.status(400).json({ error: 'Duplicate seats were provided.' });
    }

    const db = req.app.locals.db;
    const now = new Date();
    const nowIso = now.toISOString();
    const lockExpiryIso = new Date(now.getTime() + config.seatLockMinutes * 60 * 1000).toISOString();

    await releaseExpiredLocks(db, nowIso);

    const outcome = await db.transaction(async () => {
      const show = await db.get('SELECT * FROM shows WHERE id = ?', [data.showId]);
      if (!show || show.status !== 'ACTIVE' || new Date(show.start_time) <= now) {
        return { errorStatus: 400, error: 'This showtime is no longer available for booking.' };
      }

      const placeholders = uniqueSeatIds.map(() => '?').join(',');
      const seats = await db.all(
        `SELECT ss.id, ss.price, ss.status, ss.locked_by_user_id, ss.lock_expiry, st.row_label, st.seat_number
         FROM show_seats ss
         JOIN seats st ON st.id = ss.seat_id
         WHERE ss.show_id = ? AND ss.id IN (${placeholders})`,
        [data.showId, ...uniqueSeatIds]
      );

      if (seats.length !== uniqueSeatIds.length) {
        return { errorStatus: 400, error: 'One or more selected seats do not belong to this show.' };
      }

      const conflicts = [];
      for (const s of seats) {
        const lockedByOther =
          s.status === 'LOCKED' &&
          s.locked_by_user_id !== req.user.id &&
          s.lock_expiry &&
          s.lock_expiry >= nowIso;
        if (s.status === 'BOOKED' || lockedByOther) {
          conflicts.push(`${s.row_label}${s.seat_number}`);
        }
      }

      if (conflicts.length > 0) {
        return {
          errorStatus: 409,
          error: `Seat(s) ${conflicts.join(', ')} are no longer available. Please choose different seats.`,
          conflictSeats: conflicts,
        };
      }

      // Coupon validation (server source of truth)
      let coupon = null;
      if (data.couponCode && data.couponCode.trim()) {
        coupon = await db.get('SELECT * FROM coupons WHERE UPPER(code) = ?', [data.couponCode.trim().toUpperCase()]);
      }

      const pricing = calculatePriceBreakdown({
        seatPrices: seats.map((s) => s.price),
        coupon,
        showId: data.showId,
        now,
      });

      if (data.couponCode && pricing.couponError) {
        return { errorStatus: 400, error: pricing.couponError };
      }

      // Atomically lock seats for this user
      for (const s of seats) {
        await db.run(
          `UPDATE show_seats
           SET status = 'LOCKED', locked_by_user_id = ?, lock_expiry = ?
           WHERE id = ? AND (status = 'AVAILABLE' OR (status = 'LOCKED' AND locked_by_user_id = ?))`,
          [req.user.id, lockExpiryIso, s.id, req.user.id]
        );
      }

      const bookingRes = await db.run(
        `INSERT INTO bookings (
          user_id, show_id, booking_reference, status, subtotal, convenience_fee,
          tax_amount, discount_amount, coupon_code, total_amount, lock_expiry, created_at, updated_at
        ) VALUES (?, ?, NULL, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          data.showId,
          pricing.subtotal,
          pricing.convenienceFee,
          pricing.tax,
          pricing.discount,
          pricing.couponCode,
          pricing.totalAmount,
          lockExpiryIso,
          nowIso,
          nowIso,
        ]
      );
      const bookingId = bookingRes.lastInsertRowid;

      for (const s of seats) {
        await db.run(
          `INSERT INTO booking_seats (booking_id, show_seat_id, price) VALUES (?, ?, ?)`,
          [bookingId, s.id, s.price]
        );
      }

      await logAudit(db, {
        entityType: 'BOOKING',
        entityId: bookingId,
        action: 'BOOKING_CREATED_SEATS_LOCKED',
        actorUserId: req.user.id,
        metadata: { showId: data.showId, seatCount: seats.length, totalAmount: pricing.totalAmount },
      });

      return { bookingId };
    });

    if (outcome.errorStatus) {
      return res.status(outcome.errorStatus).json({
        error: outcome.error,
        conflictSeats: outcome.conflictSeats || undefined,
      });
    }

    const booking = await buildBookingDetail(db, outcome.bookingId);
    res.status(201).json({ booking });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/bookings/:id/coupon — Apply or remove coupon on a PENDING booking
const applyCouponSchema = z.object({
  couponCode: z.string().trim().max(40).nullable(),
});

router.patch('/:id/coupon', requireAuth, async (req, res, next) => {
  try {
    const bookingId = Number(req.params.id);
    const { couponCode } = applyCouponSchema.parse(req.body);
    const db = req.app.locals.db;

    await releaseExpiredLocks(db);

    const booking = await db.get('SELECT * FROM bookings WHERE id = ? AND user_id = ?', [bookingId, req.user.id]);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    if (booking.status !== 'PENDING') {
      return res.status(400).json({ error: 'Coupons can only be changed before payment.' });
    }

    const seatRows = await db.all('SELECT price FROM booking_seats WHERE booking_id = ?', [bookingId]);
    let coupon = null;
    if (couponCode && couponCode.trim()) {
      coupon = await db.get('SELECT * FROM coupons WHERE UPPER(code) = ?', [couponCode.trim().toUpperCase()]);
    }

    const pricing = calculatePriceBreakdown({
      seatPrices: seatRows.map((s) => s.price),
      coupon,
      showId: booking.show_id,
    });

    if (couponCode && pricing.couponError) {
      return res.status(400).json({ error: pricing.couponError });
    }

    await db.run(
      `UPDATE bookings
       SET subtotal = ?, convenience_fee = ?, tax_amount = ?, discount_amount = ?,
           coupon_code = ?, total_amount = ?, updated_at = ?
       WHERE id = ?`,
      [
        pricing.subtotal,
        pricing.convenienceFee,
        pricing.tax,
        pricing.discount,
        pricing.couponCode,
        pricing.totalAmount,
        new Date().toISOString(),
        bookingId,
      ]
    );

    res.json({ booking: await buildBookingDetail(db, bookingId) });
  } catch (err) {
    next(err);
  }
});

// GET /api/bookings — Current user's booking history
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    await releaseExpiredLocks(db);
    const rows = await db.all(
      `SELECT id FROM bookings WHERE user_id = ? ORDER BY created_at DESC`,
      [req.user.id]
    );
    const bookings = [];
    for (const r of rows) {
      const detail = await buildBookingDetail(db, r.id);
      if (detail) bookings.push(detail);
    }
    res.json({ bookings });
  } catch (err) {
    next(err);
  }
});

// GET /api/bookings/:id — Single booking detail (owner only)
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({ error: 'Invalid booking ID.' });
    }

    await releaseExpiredLocks(db);
    const existing = await db.get('SELECT user_id FROM bookings WHERE id = ?', [bookingId]);
    if (!existing) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    if (existing.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You are not authorized to view this booking.' });
    }

    res.json({ booking: await buildBookingDetail(db, bookingId) });
  } catch (err) {
    next(err);
  }
});

// POST /api/bookings/:id/release — Abandon pending booking & release locked seats
router.post('/:id/release', requireAuth, async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const bookingId = Number(req.params.id);
    const booking = await db.get('SELECT * FROM bookings WHERE id = ? AND user_id = ?', [bookingId, req.user.id]);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    if (booking.status !== 'PENDING') {
      return res.status(400).json({ error: 'Only pending bookings can be released.' });
    }

    const nowIso = new Date().toISOString();
    await db.transaction(async () => {
      await db.run(`UPDATE bookings SET status = 'EXPIRED', updated_at = ? WHERE id = ?`, [nowIso, bookingId]);
      await db.run(
        `UPDATE show_seats
         SET status = 'AVAILABLE', locked_by_user_id = NULL, lock_expiry = NULL
         WHERE id IN (SELECT show_seat_id FROM booking_seats WHERE booking_id = ?)
           AND status = 'LOCKED' AND locked_by_user_id = ?`,
        [bookingId, req.user.id]
      );
      await logAudit(db, {
        entityType: 'BOOKING',
        entityId: bookingId,
        action: 'BOOKING_RELEASED_BY_USER',
        actorUserId: req.user.id,
      });
    });

    res.json({ released: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/bookings/:id/cancel — Cancel eligible confirmed booking and initiate refund
router.post('/:id/cancel', requireAuth, bookingLimiter, async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const bookingId = Number(req.params.id);
    const now = new Date();
    const nowIso = now.toISOString();

    const outcome = await db.transaction(async () => {
      const booking = await db.get(
        `SELECT b.*, s.start_time AS show_start_time
         FROM bookings b
         JOIN shows s ON s.id = b.show_id
         WHERE b.id = ? AND b.user_id = ?`,
        [bookingId, req.user.id]
      );

      if (!booking) {
        return { errorStatus: 404, error: 'Booking not found.' };
      }

      const policy = calculateCancellationPolicy({
        booking,
        showStartTime: booking.show_start_time,
        now,
      });

      if (!policy.eligible) {
        return { errorStatus: 400, error: policy.reason };
      }

      await db.run(
        `UPDATE bookings SET status = 'CANCELLED', updated_at = ? WHERE id = ?`,
        [nowIso, bookingId]
      );

      // Release booked seats back to AVAILABLE
      await db.run(
        `UPDATE show_seats
         SET status = 'AVAILABLE', locked_by_user_id = NULL, lock_expiry = NULL
         WHERE id IN (SELECT show_seat_id FROM booking_seats WHERE booking_id = ?)`,
        [bookingId]
      );

      const refundStatus = policy.refundAmount > 0 ? 'INITIATED' : 'NOT_APPLICABLE';
      await db.run(
        `INSERT INTO refunds (booking_id, amount, status, reason, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          bookingId,
          policy.refundAmount,
          refundStatus,
          policy.policySummary,
          nowIso,
          nowIso,
        ]
      );

      await logAudit(db, {
        entityType: 'BOOKING',
        entityId: bookingId,
        action: 'BOOKING_CANCELLED',
        actorUserId: req.user.id,
        metadata: { refundAmount: policy.refundAmount, refundStatus },
      });

      return { ok: true };
    });

    if (outcome.errorStatus) {
      return res.status(outcome.errorStatus).json({ error: outcome.error });
    }

    res.json({ booking: await buildBookingDetail(db, bookingId) });
  } catch (err) {
    next(err);
  }
});

export default router;
export { buildBookingDetail };

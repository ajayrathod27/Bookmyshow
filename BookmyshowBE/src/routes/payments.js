import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { paymentLimiter } from '../middleware/rateLimits.js';
import { releaseExpiredLocks } from '../db/database.js';
import { generateBookingReference, generatePaymentReference } from '../utils/bookingRef.js';
import { logAudit } from '../utils/audit.js';
import { buildBookingDetail } from './bookings.js';

const router = Router();

const processPaymentSchema = z.object({
  bookingId: z.number().int().positive(),
  paymentMethod: z.enum(['UPI', 'CARD', 'NET_BANKING', 'WALLET']),
  idempotencyKey: z.string().trim().min(8, 'Idempotency key is required.').max(120),
  // Sandbox simulation control (clearly labeled in UI)
  simulateOutcome: z.enum(['SUCCESS', 'FAILED']).optional().default('SUCCESS'),
});

// POST /api/payments/process — Idempotent sandbox payment processing & server-side booking confirmation
router.post('/process', requireAuth, paymentLimiter, async (req, res, next) => {
  try {
    const data = processPaymentSchema.parse(req.body);
    const db = req.app.locals.db;
    const now = new Date();
    const nowIso = now.toISOString();

    // Check idempotency key first to avoid duplicate payment processing
    const existingPayment = await db.get(
      'SELECT * FROM payments WHERE idempotency_key = ?',
      [data.idempotencyKey]
    );
    if (existingPayment) {
      const booking = await buildBookingDetail(db, existingPayment.booking_id);
      if (!booking || booking.userId !== req.user.id) {
        return res.status(409).json({ error: 'Duplicate payment request key.' });
      }
      return res.json({
        duplicate: true,
        paymentStatus: existingPayment.status,
        booking,
      });
    }

    await releaseExpiredLocks(db, nowIso);

    const result = await db.transaction(async () => {
      const booking = await db.get('SELECT * FROM bookings WHERE id = ?', [data.bookingId]);
      if (!booking) {
        return { errorStatus: 404, error: 'Booking not found.' };
      }
      if (booking.user_id !== req.user.id) {
        return { errorStatus: 403, error: 'You are not authorized to pay for this booking.' };
      }
      if (booking.status === 'CONFIRMED') {
        return { alreadyConfirmed: true, bookingId: booking.id };
      }
      if (booking.status === 'EXPIRED' || (booking.lock_expiry && booking.lock_expiry < nowIso)) {
        return {
          errorStatus: 409,
          error: 'Your seat hold has expired. Please select your seats again.',
        };
      }
      if (booking.status !== 'PENDING') {
        return {
          errorStatus: 400,
          error: `This booking cannot be paid because its status is ${booking.status}.`,
        };
      }

      // Verify seats are still locked by this user
      const seats = await db.all(
        `SELECT ss.id, ss.status, ss.locked_by_user_id, st.row_label, st.seat_number
         FROM booking_seats bs
         JOIN show_seats ss ON ss.id = bs.show_seat_id
         JOIN seats st ON st.id = ss.seat_id
         WHERE bs.booking_id = ?`,
        [booking.id]
      );

      for (const s of seats) {
        if (s.status !== 'LOCKED' || s.locked_by_user_id !== req.user.id) {
          return {
            errorStatus: 409,
            error: `Seat ${s.row_label}${s.seat_number} is no longer held by you. Please restart seat selection.`,
          };
        }
      }

      const providerRef = generatePaymentReference();

      if (data.simulateOutcome === 'FAILED') {
        await db.run(
          `INSERT INTO payments (
            booking_id, provider_reference, idempotency_key, payment_method,
            amount, status, failure_reason, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'FAILED', ?, ?, ?)`,
          [
            booking.id,
            providerRef,
            data.idempotencyKey,
            data.paymentMethod,
            booking.total_amount,
            'Sandbox payment declined by issuer.',
            nowIso,
            nowIso,
          ]
        );

        await db.run(
          `UPDATE bookings SET status = 'FAILED', updated_at = ? WHERE id = ?`,
          [nowIso, booking.id]
        );

        // Release seats back to AVAILABLE upon failed payment
        await db.run(
          `UPDATE show_seats
           SET status = 'AVAILABLE', locked_by_user_id = NULL, lock_expiry = NULL
           WHERE id IN (SELECT show_seat_id FROM booking_seats WHERE booking_id = ?)
             AND locked_by_user_id = ?`,
          [booking.id, req.user.id]
        );

        await logAudit(db, {
          entityType: 'PAYMENT',
          entityId: providerRef,
          action: 'PAYMENT_FAILED_SEATS_RELEASED',
          actorUserId: req.user.id,
          metadata: { bookingId: booking.id, method: data.paymentMethod },
        });

        return { paymentStatus: 'FAILED', bookingId: booking.id };
      }

      // SUCCESS: verify & confirm booking atomically
      const bookingRef = generateBookingReference();
      await db.run(
        `INSERT INTO payments (
          booking_id, provider_reference, idempotency_key, payment_method,
          amount, status, failure_reason, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'SUCCESS', NULL, ?, ?)`,
        [
          booking.id,
          providerRef,
          data.idempotencyKey,
          data.paymentMethod,
          booking.total_amount,
          nowIso,
          nowIso,
        ]
      );

      await db.run(
        `UPDATE bookings
         SET status = 'CONFIRMED', booking_reference = ?, lock_expiry = NULL, updated_at = ?
         WHERE id = ?`,
        [bookingRef, nowIso, booking.id]
      );

      await db.run(
        `UPDATE show_seats
         SET status = 'BOOKED', locked_by_user_id = NULL, lock_expiry = NULL
         WHERE id IN (SELECT show_seat_id FROM booking_seats WHERE booking_id = ?)`,
        [booking.id]
      );

      if (booking.coupon_code) {
        await db.run(
          `UPDATE coupons SET used_count = used_count + 1 WHERE UPPER(code) = ?`,
          [booking.coupon_code.toUpperCase()]
        );
      }

      await logAudit(db, {
        entityType: 'BOOKING',
        entityId: booking.id,
        action: 'BOOKING_CONFIRMED',
        actorUserId: req.user.id,
        metadata: { bookingReference: bookingRef, paymentReference: providerRef, method: data.paymentMethod },
      });

      return { paymentStatus: 'SUCCESS', bookingId: booking.id };
    });

    if (result.errorStatus) {
      return res.status(result.errorStatus).json({ error: result.error });
    }

    const booking = await buildBookingDetail(db, result.bookingId);
    res.json({
      duplicate: Boolean(result.alreadyConfirmed),
      paymentStatus: result.alreadyConfirmed ? 'SUCCESS' : result.paymentStatus,
      booking,
    });
  } catch (err) {
    next(err);
  }
});

export default router;

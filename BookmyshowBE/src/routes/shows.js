import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import { releaseExpiredLocks } from '../db/database.js';
import { config } from '../config.js';

const router = Router();

// GET /api/shows/:showId/seats
router.get('/:showId/seats', optionalAuth, async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const showId = Number(req.params.showId);
    if (!Number.isInteger(showId) || showId <= 0) {
      return res.status(400).json({ error: 'Invalid show ID.' });
    }

    await releaseExpiredLocks(db);

    const show = await db.get(
      `SELECT
         s.id, s.start_time, s.format, s.language, s.base_price, s.status,
         m.id AS movie_id, m.title AS movie_title, m.duration_minutes, m.certificate, m.poster_url,
         sc.id AS screen_id, sc.name AS screen_name,
         t.id AS theatre_id, t.name AS theatre_name, t.address AS theatre_address,
         c.id AS city_id, c.name AS city_name
       FROM shows s
       JOIN movies m ON m.id = s.movie_id
       JOIN screens sc ON sc.id = s.screen_id
       JOIN theatres t ON t.id = sc.theatre_id
       JOIN cities c ON c.id = t.city_id
       WHERE s.id = ?`,
      [showId]
    );

    if (!show) {
      return res.status(404).json({ error: 'Show not found.' });
    }

    const isExpired = new Date(show.start_time) <= new Date();
    if (show.status !== 'ACTIVE' || isExpired) {
      return res.status(400).json({ error: 'This showtime is no longer available for booking.' });
    }

    const seatRows = await db.all(
      `SELECT
         ss.id AS show_seat_id,
         ss.seat_id,
         ss.price,
         ss.status,
         ss.locked_by_user_id,
         ss.lock_expiry,
         st.row_label,
         st.seat_number,
         st.category
       FROM show_seats ss
       JOIN seats st ON st.id = ss.seat_id
       WHERE ss.show_id = ?
       ORDER BY st.row_label ASC, st.seat_number ASC`,
      [showId]
    );

    const currentUserId = req.user?.id ?? null;
    const rowsMap = new Map();
    const categoriesMap = new Map();

    for (const s of seatRows) {
      if (!categoriesMap.has(s.category)) {
        categoriesMap.set(s.category, { category: s.category, price: s.price });
      }
      if (!rowsMap.has(s.row_label)) {
        rowsMap.set(s.row_label, {
          rowLabel: s.row_label,
          category: s.category,
          price: s.price,
          seats: [],
        });
      }
      const isLockedByMe = s.status === 'LOCKED' && currentUserId != null && s.locked_by_user_id === currentUserId;
      rowsMap.get(s.row_label).seats.push({
        showSeatId: s.show_seat_id,
        seatId: s.seat_id,
        rowLabel: s.row_label,
        seatNumber: s.seat_number,
        label: `${s.row_label}${s.seat_number}`,
        category: s.category,
        price: s.price,
        status: s.status,
        lockedByMe: isLockedByMe,
        lockExpiry: s.status === 'LOCKED' ? s.lock_expiry : null,
      });
    }

    res.json({
      show: {
        id: show.id,
        startTime: show.start_time,
        format: show.format,
        language: show.language,
        movieId: show.movie_id,
        movieTitle: show.movie_title,
        durationMinutes: show.duration_minutes,
        certificate: show.certificate,
        posterUrl: show.poster_url,
        screenId: show.screen_id,
        screenName: show.screen_name,
        theatreId: show.theatre_id,
        theatreName: show.theatre_name,
        theatreAddress: show.theatre_address,
        cityId: show.city_id,
        cityName: show.city_name,
      },
      pricingConfig: {
        convenienceFeePerTicket: config.convenienceFeePerTicket,
        taxRate: config.taxRate,
        seatLockMinutes: config.seatLockMinutes,
        maxSeatsPerBooking: config.maxSeatsPerBooking,
      },
      categories: [...categoriesMap.values()],
      rows: [...rowsMap.values()],
    });
  } catch (err) {
    next(err);
  }
});

export default router;

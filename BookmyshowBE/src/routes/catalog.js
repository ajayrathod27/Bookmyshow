import { Router } from 'express';
import { searchLimiter } from '../middleware/rateLimits.js';

const router = Router();

function formatMovie(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    synopsis: row.synopsis,
    language: row.language,
    genre: row.genre,
    durationMinutes: row.duration_minutes,
    certificate: row.certificate,
    rating: row.rating,
    cast: JSON.parse(row.cast_json || '[]'),
    crew: JSON.parse(row.crew_json || '[]'),
    formats: JSON.parse(row.formats_json || '["2D"]'),
    posterUrl: row.poster_url,
    bannerUrl: row.banner_url,
    releaseDate: row.release_date,
    status: row.status,
  };
}

// GET /api/cities
router.get('/cities', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const cities = await db.all('SELECT id, name, state FROM cities ORDER BY name ASC');
    res.json({ cities });
  } catch (err) {
    next(err);
  }
});

// GET /api/filters
router.get('/filters', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const rows = await db.all(`SELECT language, genre, formats_json FROM movies WHERE status = 'ACTIVE'`);
    const languages = new Set();
    const genres = new Set();
    const formats = new Set();

    for (const r of rows) {
      if (r.language) languages.add(r.language);
      if (r.genre) genres.add(r.genre);
      for (const f of JSON.parse(r.formats_json || '[]')) formats.add(f);
    }

    res.json({
      languages: [...languages].sort(),
      genres: [...genres].sort(),
      formats: [...formats].sort(),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/movies?cityId=&q=&language=&genre=&format=
router.get('/movies', searchLimiter, async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const { cityId, q, language, genre, format } = req.query;

    const params = [];
    let sql = `SELECT DISTINCT m.* FROM movies m`;

    if (cityId) {
      sql += `
        JOIN shows s ON s.movie_id = m.id AND s.status = 'ACTIVE'
        JOIN screens sc ON sc.id = s.screen_id
        JOIN theatres t ON t.id = sc.theatre_id
      `;
    }

    sql += ` WHERE m.status = 'ACTIVE'`;

    if (cityId) {
      sql += ` AND t.city_id = ?`;
      params.push(Number(cityId));
    }
    if (q && String(q).trim()) {
      sql += ` AND LOWER(m.title) LIKE ?`;
      params.push(`%${String(q).trim().toLowerCase()}%`);
    }
    if (language && String(language).trim()) {
      sql += ` AND LOWER(m.language) = ?`;
      params.push(String(language).trim().toLowerCase());
    }
    if (genre && String(genre).trim()) {
      sql += ` AND LOWER(m.genre) = ?`;
      params.push(String(genre).trim().toLowerCase());
    }

    sql += ` ORDER BY m.rating DESC, m.title ASC`;

    let movies = (await db.all(sql, params)).map(formatMovie);

    if (format && String(format).trim()) {
      const targetFormat = String(format).trim().toLowerCase();
      movies = movies.filter((m) => m.formats.some((f) => f.toLowerCase() === targetFormat));
    }

    res.json({ movies });
  } catch (err) {
    next(err);
  }
});

// GET /api/movies/:id
router.get('/movies/:id', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const movieId = Number(req.params.id);
    if (!Number.isInteger(movieId) || movieId <= 0) {
      return res.status(400).json({ error: 'Invalid movie ID.' });
    }
    const row = await db.get(`SELECT * FROM movies WHERE id = ? AND status = 'ACTIVE'`, [movieId]);
    if (!row) {
      return res.status(404).json({ error: 'Movie not found.' });
    }
    res.json({ movie: formatMovie(row) });
  } catch (err) {
    next(err);
  }
});

// GET /api/movies/:id/shows?cityId=&date=YYYY-MM-DD
router.get('/movies/:id/shows', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const movieId = Number(req.params.id);
    const cityId = Number(req.query.cityId);
    const dateFilter = req.query.date ? String(req.query.date).trim() : null;

    if (!Number.isInteger(movieId) || movieId <= 0) {
      return res.status(400).json({ error: 'Invalid movie ID.' });
    }

    const movie = await db.get(`SELECT * FROM movies WHERE id = ? AND status = 'ACTIVE'`, [movieId]);
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found.' });
    }

    const params = [movieId];
    let sql = `
      SELECT
        s.id AS show_id,
        s.start_time,
        s.format,
        s.language,
        s.base_price,
        s.status,
        sc.id AS screen_id,
        sc.name AS screen_name,
        t.id AS theatre_id,
        t.name AS theatre_name,
        t.address AS theatre_address,
        c.id AS city_id,
        c.name AS city_name,
        (SELECT COUNT(*) FROM show_seats ss WHERE ss.show_id = s.id AND ss.status = 'AVAILABLE') AS available_seats,
        (SELECT COUNT(*) FROM show_seats ss WHERE ss.show_id = s.id) AS total_seats,
        (SELECT MIN(ss.price) FROM show_seats ss WHERE ss.show_id = s.id) AS starting_price
      FROM shows s
      JOIN screens sc ON sc.id = s.screen_id
      JOIN theatres t ON t.id = sc.theatre_id
      JOIN cities c ON c.id = t.city_id
      WHERE s.movie_id = ? AND s.status = 'ACTIVE'
    `;

    if (Number.isInteger(cityId) && cityId > 0) {
      sql += ` AND c.id = ?`;
      params.push(cityId);
    }

    sql += ` ORDER BY t.name ASC, s.start_time ASC`;

    const now = new Date();
    const rows = await db.all(sql, params);

    const availableDatesSet = new Set();
    const filteredRows = [];

    for (const r of rows) {
      const start = new Date(r.start_time);
      // Exclude expired showtimes
      if (start <= now) continue;
      const localDateKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
      availableDatesSet.add(localDateKey);
      if (!dateFilter || localDateKey === dateFilter) {
        filteredRows.push({ ...r, dateKey: localDateKey });
      }
    }

    // Group by theatre
    const theatreMap = new Map();
    for (const r of filteredRows) {
      if (!theatreMap.has(r.theatre_id)) {
        theatreMap.set(r.theatre_id, {
          theatreId: r.theatre_id,
          name: r.theatre_name,
          address: r.theatre_address,
          cityId: r.city_id,
          cityName: r.city_name,
          shows: [],
        });
      }
      theatreMap.get(r.theatre_id).shows.push({
        id: r.show_id,
        screenId: r.screen_id,
        screenName: r.screen_name,
        startTime: r.start_time,
        format: r.format,
        language: r.language,
        startingPrice: r.starting_price ?? r.base_price,
        availableSeats: r.available_seats,
        totalSeats: r.total_seats,
      });
    }

    res.json({
      movie: formatMovie(movie),
      availableDates: [...availableDatesSet].sort(),
      theatres: [...theatreMap.values()],
    });
  } catch (err) {
    next(err);
  }
});

export default router;

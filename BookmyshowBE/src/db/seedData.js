import { hashPassword } from '../utils/password.js';

function makePosterDataUrl(title, tagline, accentHex, darkHex) {
  const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeTag = tagline.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${darkHex}"/>
        <stop offset="100%" stop-color="${accentHex}"/>
      </linearGradient>
    </defs>
    <rect width="400" height="600" fill="url(#g)"/>
    <circle cx="320" cy="110" r="140" fill="rgba(255,255,255,0.08)"/>
    <circle cx="70" cy="480" r="180" fill="rgba(0,0,0,0.18)"/>
    <rect x="28" y="28" width="110" height="28" rx="14" fill="rgba(255,255,255,0.18)"/>
    <text x="83" y="47" font-family="system-ui,Segoe UI,sans-serif" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="1.2">CINEPULSE</text>
    <text x="32" y="430" font-family="system-ui,Segoe UI,sans-serif" font-size="34" font-weight="800" fill="#ffffff">${safeTitle}</text>
    <text x="32" y="468" font-family="system-ui,Segoe UI,sans-serif" font-size="16" font-weight="500" fill="rgba(255,255,255,0.88)">${safeTag}</text>
    <rect x="32" y="500" width="64" height="4" rx="2" fill="#ffffff" opacity="0.7"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function buildSeatsForScreen() {
  const rows = [
    { label: 'A', category: 'SILVER', count: 10 },
    { label: 'B', category: 'SILVER', count: 10 },
    { label: 'C', category: 'GOLD', count: 10 },
    { label: 'D', category: 'GOLD', count: 10 },
    { label: 'E', category: 'PLATINUM', count: 10 },
    { label: 'F', category: 'RECLINER', count: 8 },
  ];
  const seats = [];
  for (const row of rows) {
    for (let num = 1; num <= row.count; num++) {
      seats.push({ row_label: row.label, seat_number: num, category: row.category });
    }
  }
  return seats;
}

const CATEGORY_MULTIPLIER = {
  SILVER: 1.0,
  GOLD: 1.25,
  PLATINUM: 1.55,
  RECLINER: 2.0,
};

function makeShowIso(dayOffset, hour, minute) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export async function seedDatabase(db) {
  const existing = await db.get('SELECT COUNT(*) AS count FROM cities');
  if (existing && existing.count > 0) {
    return { seeded: false, reason: 'Database already contains data.' };
  }

  return db.transaction(async () => {
    const nowIso = new Date().toISOString();

    // 1. Demo user
    await db.run(
      `INSERT INTO users (name, email, phone, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      ['Aarav Sharma', 'demo@cinepulse.example', '9876543210', hashPassword('Demo@1234'), nowIso]
    );

    // 2. Cities
    const cityDefs = [
      { name: 'Mumbai', state: 'Maharashtra' },
      { name: 'Bengaluru', state: 'Karnataka' },
      { name: 'Delhi NCR', state: 'Delhi' },
      { name: 'Pune', state: 'Maharashtra' },
    ];
    const cityIds = {};
    for (const c of cityDefs) {
      const res = await db.run('INSERT INTO cities (name, state) VALUES (?, ?)', [c.name, c.state]);
      cityIds[c.name] = res.lastInsertRowid;
    }

    // 3. Movies (original fictional titles & posters)
    const movieDefs = [
      {
        title: 'Monsoon Meridian',
        synopsis:
          'When a deep-sea cartographer uncovers an unmarked coastal railway beneath the Western Ghats, she races against the coming monsoon to decode a century-old expedition log.',
        language: 'Hindi',
        genre: 'Thriller',
        duration_minutes: 138,
        certificate: 'UA',
        rating: 8.6,
        cast: ['Meera Nair', 'Kabir Deshmukh', 'Rohan Kulkarni', 'Ananya Rao'],
        crew: ['Director: Vikramaditya Sen', 'Music: Priya Menon', 'Cinematography: Dev Patel'],
        formats: ['2D', 'IMAX', '4DX'],
        poster_url: makePosterDataUrl('Monsoon Meridian', 'Every map hides a secret', '#B71C1C', '#1A1C2C'),
        release_date: '2026-12-18',
      },
      {
        title: 'Orbit Nine',
        synopsis:
          'A solitary communications engineer stationed above the lunar far side picks up a rhythmic broadcast matching a spacecraft presumed lost twenty years earlier.',
        language: 'English',
        genre: 'Sci-Fi',
        duration_minutes: 146,
        certificate: 'UA',
        rating: 8.9,
        cast: ['Elena Vance', 'Marcus Cole', 'Arjun Mehta', 'Sofia Lin'],
        crew: ['Director: Daniel Brooks', 'Music: Clara Zimmer', 'VFX: Horizon Lab'],
        formats: ['2D', 'IMAX', '3D'],
        poster_url: makePosterDataUrl('Orbit Nine', 'Silence carries a signal', '#1565C0', '#0D1321'),
        release_date: '2026-12-11',
      },
      {
        title: 'Chai & Compass',
        synopsis:
          'Two estranged siblings inherit a quirky hill-station bookshop and embark on a hilarious cross-country train journey to return a suitcase full of unsent postcards.',
        language: 'Hindi',
        genre: 'Comedy',
        duration_minutes: 124,
        certificate: 'U',
        rating: 8.1,
        cast: ['Siddharth Verma', 'Neha Kapoor', 'Boman Roy', 'Tara Joshi'],
        crew: ['Director: Radhika Iyer', 'Music: Amit Trivedi-style', 'Writer: Kunal Bose'],
        formats: ['2D'],
        poster_url: makePosterDataUrl('Chai & Compass', 'A detour worth taking', '#E65100', '#2E1A12'),
        release_date: '2026-12-20',
      },
      {
        title: 'Kaveri Echoes',
        synopsis:
          'Set across a bustling river town, a retired violin maker mentors a spirited teenager preparing for the region’s oldest classical music festival.',
        language: 'Kannada',
        genre: 'Drama',
        duration_minutes: 132,
        certificate: 'U',
        rating: 8.8,
        cast: ['Prakash Shetty', 'Kavya Hegde', 'Suresh Bhat'],
        crew: ['Director: Mahesh Gowda', 'Music: Raghu Rao'],
        formats: ['2D'],
        poster_url: makePosterDataUrl('Kaveri Echoes', 'Music binds every shore', '#2E7D32', '#102116'),
        release_date: '2026-12-04',
      },
      {
        title: 'Velvet Drift',
        synopsis:
          'A midnight jazz pianist gets entangled in an art heist after mistakenly swapping sheet music cases with a stranger at an airport lounge.',
        language: 'English',
        genre: 'Action',
        duration_minutes: 118,
        certificate: 'UA',
        rating: 7.9,
        cast: ['Julian Mercer', 'Aisha Khan', 'Victor Hale'],
        crew: ['Director: Maya Alvarez', 'Action: Tom Reeves'],
        formats: ['2D', '4DX'],
        poster_url: makePosterDataUrl('Velvet Drift', 'Hit the wrong note, run', '#6A1B9A', '#1B1026'),
        release_date: '2026-12-15',
      },
      {
        title: 'Deccan Dusk',
        synopsis:
          'An architectural historian returns to Hyderabad to document a vanishing stepwell and uncovers a heartwarming mystery spanning three generations.',
        language: 'Telugu',
        genre: 'Drama',
        duration_minutes: 141,
        certificate: 'U',
        rating: 8.4,
        cast: ['Karthik Reddy', 'Shruti Varma', 'Raghav Rao'],
        crew: ['Director: Srinivas Murthy', 'Music: Devi Prasad'],
        formats: ['2D', '3D'],
        poster_url: makePosterDataUrl('Deccan Dusk', 'Stone remembers what we forget', '#AD1457', '#24111A'),
        release_date: '2026-12-22',
      },
      {
        title: 'Paper Cranes',
        synopsis:
          'An animated adventure about a young origami artist whose folded birds come alive to guide a lost star back to the night sky.',
        language: 'English',
        genre: 'Animation',
        duration_minutes: 102,
        certificate: 'U',
        rating: 8.7,
        cast: ['Voice: Maya Lin', 'Voice: Noah Parker', 'Voice: Diya Sen'],
        crew: ['Director: Kenji Sato', 'Animation: Cloudline Studio'],
        formats: ['2D', '3D'],
        poster_url: makePosterDataUrl('Paper Cranes', 'Fold a wish, take flight', '#00838F', '#0C2229'),
        release_date: '2026-12-25',
      },
      {
        title: 'Red Signal',
        synopsis:
          'During one stormy night inside a metropolitan rail control room, a rookie dispatcher uncovers a coordinated sabotage attempt across the city network.',
        language: 'Marathi',
        genre: 'Thriller',
        duration_minutes: 129,
        certificate: 'UA',
        rating: 8.3,
        cast: ['Omkar Joshi', 'Sai Kulkarni', 'Mangesh Desai'],
        crew: ['Director: Ashwin Kale', 'Sound: Nikhil Shah'],
        formats: ['2D', 'IMAX'],
        poster_url: makePosterDataUrl('Red Signal', 'One line between chaos and calm', '#C62828', '#1F1212'),
        release_date: '2026-12-19',
      },
      {
        title: 'King',
        synopsis:
          'An explosive high-octane action thriller starring Shah Rukh Khan, directed by Siddharth Anand and produced by Red Chillies Entertainment.',
        language: 'Hindi',
        genre: 'Action',
        duration_minutes: 155,
        certificate: 'UA',
        rating: 9.0,
        cast: ['Shah Rukh Khan'],
        crew: ['Director: Siddharth Anand', 'Production: Red Chillies Entertainment'],
        formats: ['2D', 'IMAX', '4DX'],
        poster_url: '/posters/king.png',
        release_date: '2026-12-24',
      },
    ];

    const movieIds = [];
    for (const m of movieDefs) {
      const res = await db.run(
        `INSERT INTO movies (
          title, synopsis, language, genre, duration_minutes, certificate, rating,
          cast_json, crew_json, formats_json, poster_url, banner_url, release_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
        [
          m.title,
          m.synopsis,
          m.language,
          m.genre,
          m.duration_minutes,
          m.certificate,
          m.rating,
          JSON.stringify(m.cast),
          JSON.stringify(m.crew),
          JSON.stringify(m.formats),
          m.poster_url,
          m.poster_url,
          m.release_date,
        ]
      );
      movieIds.push({ id: res.lastInsertRowid, ...m });
    }

    // 4. Theatres, Screens & Seats
    const theatreDefs = [
      { city: 'Mumbai', name: 'Aurora Multiplex', address: 'Lower Parel, High Street Galleria', screens: ['Screen 1 (Dolby Atmos)', 'Screen 2 (IMAX)'] },
      { city: 'Mumbai', name: 'Harbour View Cinemas', address: 'Bandra West, Linking Promenade', screens: ['Audi 1', 'Audi 2'] },
      { city: 'Bengaluru', name: 'Metro Star Cinema', address: 'Indiranagar, 100 Feet Road', screens: ['Screen 1 (Laser)', 'Screen 2'] },
      { city: 'Bengaluru', name: 'Canvas Talkies', address: 'Koramangala, 4th Block', screens: ['Hall A'] },
      { city: 'Delhi NCR', name: 'Capital Crown Cinemas', address: 'Connaught Place, Inner Circle', screens: ['Screen 1 (IMAX)', 'Screen 2'] },
      { city: 'Pune', name: 'Sahyadri Cineplex', address: 'Koregaon Park, North Main Road', screens: ['Audi 1', 'Audi 2'] },
    ];

    const seatTemplate = buildSeatsForScreen();
    const screensByCity = {};

    for (const t of theatreDefs) {
      const tRes = await db.run(
        'INSERT INTO theatres (name, address, city_id) VALUES (?, ?, ?)',
        [t.name, t.address, cityIds[t.city]]
      );
      const theatreId = tRes.lastInsertRowid;
      if (!screensByCity[t.city]) screensByCity[t.city] = [];

      for (const sName of t.screens) {
        const sRes = await db.run('INSERT INTO screens (theatre_id, name) VALUES (?, ?)', [theatreId, sName]);
        const screenId = sRes.lastInsertRowid;
        const seatIds = [];
        for (const seat of seatTemplate) {
          const seatRes = await db.run(
            'INSERT INTO seats (screen_id, row_label, seat_number, category) VALUES (?, ?, ?, ?)',
            [screenId, seat.row_label, seat.seat_number, seat.category]
          );
          seatIds.push({ id: seatRes.lastInsertRowid, category: seat.category });
        }
        screensByCity[t.city].push({ screenId, theatreName: t.name, seatIds });
      }
    }

    // 5. Shows across next 5 days (day 0 to day 4)
    const timeSlots = [
      { hour: 10, minute: 30, base: 180 },
      { hour: 14, minute: 15, base: 220 },
      { hour: 18, minute: 0, base: 260 },
      { hour: 21, minute: 30, base: 240 },
    ];

    let showCount = 0;
    for (const cityName of Object.keys(screensByCity)) {
      const cityScreens = screensByCity[cityName];
      for (let mIdx = 0; mIdx < movieIds.length; mIdx++) {
        const movie = movieIds[mIdx];
        const screen = cityScreens[mIdx % cityScreens.length];
        for (let day = 0; day < 5; day++) {
          // Pick 2-3 showtimes per movie per day
          const slotIndices = day % 2 === 0 ? [0, 2, 3] : [1, 2];
          for (const slotIdx of slotIndices) {
            const slot = timeSlots[slotIdx];
            const format = movie.formats[slotIdx % movie.formats.length];
            const formatBonus = format === 'IMAX' ? 80 : format === '4DX' ? 120 : format === '3D' ? 50 : 0;
            const basePrice = slot.base + formatBonus;
            const startTime = makeShowIso(day, slot.hour, slot.minute);

            const showRes = await db.run(
              `INSERT INTO shows (movie_id, screen_id, start_time, format, language, base_price, status)
               VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
              [movie.id, screen.screenId, startTime, format, movie.language, basePrice]
            );
            const showId = showRes.lastInsertRowid;
            showCount++;

            // Pre-book a few deterministic seats so the seat map looks realistic
            for (let i = 0; i < screen.seatIds.length; i++) {
              const s = screen.seatIds[i];
              const price = Math.round(basePrice * CATEGORY_MULTIPLIER[s.category]);
              const preBooked = (showId + i) % 13 === 0 || (showId + i) % 19 === 0;
              await db.run(
                `INSERT INTO show_seats (show_id, seat_id, price, status)
                 VALUES (?, ?, ?, ?)`,
                [showId, s.id, price, preBooked ? 'BOOKED' : 'AVAILABLE']
              );
            }
          }
        }
      }
    }

    // 6. Coupons
    const couponDefs = [
      {
        code: 'WELCOME100',
        description: 'Flat ₹100 off on bookings above ₹350',
        discount_type: 'FLAT',
        discount_value: 100,
        max_discount: 100,
        min_order_amount: 350,
        usage_limit: 500,
        valid_from: '2025-01-01T00:00:00.000Z',
        valid_until: '2028-12-31T23:59:59.000Z',
      },
      {
        code: 'CINE20',
        description: '20% off up to ₹150 on ticket subtotal',
        discount_type: 'PERCENT',
        discount_value: 20,
        max_discount: 150,
        min_order_amount: 200,
        usage_limit: 1000,
        valid_from: '2025-01-01T00:00:00.000Z',
        valid_until: '2028-12-31T23:59:59.000Z',
      },
      {
        code: 'EXPIRED50',
        description: 'Expired sample coupon',
        discount_type: 'FLAT',
        discount_value: 50,
        max_discount: 50,
        min_order_amount: 100,
        usage_limit: 100,
        valid_from: '2020-01-01T00:00:00.000Z',
        valid_until: '2021-01-01T00:00:00.000Z',
      },
    ];

    for (const c of couponDefs) {
      await db.run(
        `INSERT INTO coupons (
          code, description, discount_type, discount_value, max_discount,
          min_order_amount, usage_limit, valid_from, valid_until, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          c.code,
          c.description,
          c.discount_type,
          c.discount_value,
          c.max_discount,
          c.min_order_amount,
          c.usage_limit,
          c.valid_from,
          c.valid_until,
        ]
      );
    }

    return {
      seeded: true,
      cities: cityDefs.length,
      movies: movieDefs.length,
      theatres: theatreDefs.length,
      shows: showCount,
      coupons: couponDefs.length,
    };
  });
}

import { Router } from 'express';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimits.js';
import { logAudit } from '../utils/audit.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name (at least 2 characters).').max(80),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,13}$/, 'Please enter a valid phone number (10-13 digits).'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(100),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Please enter your password.'),
});

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const db = req.app.locals.db;

    const existing = await db.get('SELECT id FROM users WHERE email = ?', [data.email]);
    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        fieldErrors: { email: 'Email is already registered.' },
      });
    }

    const nowIso = new Date().toISOString();
    const passwordHash = hashPassword(data.password);
    const result = await db.run(
      `INSERT INTO users (name, email, phone, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [data.name, data.email, data.phone, passwordHash, nowIso]
    );

    const user = {
      id: result.lastInsertRowid,
      name: data.name,
      email: data.email,
      phone: data.phone,
      created_at: nowIso,
    };

    await logAudit(db, {
      entityType: 'USER',
      entityId: user.id,
      action: 'USER_REGISTERED',
      actorUserId: user.id,
    });

    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const db = req.app.locals.db;

    const userRow = await db.get(
      'SELECT id, name, email, phone, password_hash, created_at FROM users WHERE email = ?',
      [data.email]
    );
    if (!userRow || !verifyPassword(data.password, userRow.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      phone: userRow.phone,
      created_at: userRow.created_at,
    };

    const token = signToken(user);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;

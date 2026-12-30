import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
  }
  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const db = req.app.locals.db;
    const user = await db.get(
      'SELECT id, name, email, phone, created_at FROM users WHERE id = ?',
      [payload.sub]
    );
    if (!user) {
      return res.status(401).json({ error: 'Account not found. Please sign in again.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

export async function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const db = req.app.locals.db;
      const user = await db.get(
        'SELECT id, name, email, phone FROM users WHERE id = ?',
        [payload.sub]
      );
      if (user) req.user = user;
    } catch {
      // Ignore invalid optional token
    }
  }
  next();
}

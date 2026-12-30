import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export const config = {
  port: parseNumber(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'cinepulse-dev-only-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  dbClient: (process.env.DB_CLIENT || 'mysql').toLowerCase(),
  dbHost: process.env.DB_HOST || '127.0.0.1',
  dbPort: parseNumber(process.env.DB_PORT, 3306),
  dbUser: process.env.DB_USER || 'root',
  dbPassword: process.env.DB_PASSWORD || '',
  dbName: process.env.DB_NAME || 'BookmyshowDB',
  dbPath: process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.resolve(__dirname, '../data/cinepulse.db'),
  timezone: process.env.TIMEZONE || 'Asia/Kolkata',

  // Configurable business rules
  seatLockMinutes: parseNumber(process.env.SEAT_LOCK_MINUTES, 10),
  convenienceFeePerTicket: parseNumber(process.env.CONVENIENCE_FEE_PER_TICKET, 30),
  taxRate: parseNumber(process.env.TAX_RATE, 0.18),
  cancellationWindowMinutes: parseNumber(process.env.CANCELLATION_WINDOW_MINUTES, 120),
  refundPercentage: parseNumber(process.env.REFUND_PERCENTAGE, 0.8),
  maxSeatsPerBooking: parseNumber(process.env.MAX_SEATS_PER_BOOKING, 10),
};

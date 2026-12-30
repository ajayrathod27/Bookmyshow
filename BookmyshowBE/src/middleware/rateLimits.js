import rateLimit from 'express-rate-limit';

function makeLimiter(max, windowMs, message) {
  if (process.env.NODE_ENV === 'test') {
    return (_req, _res, next) => next();
  }
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message },
  });
}

export const authLimiter = makeLimiter(
  25,
  15 * 60 * 1000,
  'Too many authentication attempts. Please try again in a few minutes.'
);

export const searchLimiter = makeLimiter(
  120,
  60 * 1000,
  'Too many search requests. Please slow down.'
);

export const bookingLimiter = makeLimiter(
  40,
  5 * 60 * 1000,
  'Too many booking requests. Please wait a moment and retry.'
);

export const paymentLimiter = makeLimiter(
  30,
  5 * 60 * 1000,
  'Too many payment attempts. Please wait a moment and retry.'
);

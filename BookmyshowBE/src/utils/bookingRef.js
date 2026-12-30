import crypto from 'node:crypto';

export function generateBookingReference() {
  const datePart = new Date().toISOString().slice(2, 10).replaceAll('-', '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CP-${datePart}-${randomPart}`;
}

export function generatePaymentReference() {
  const randomPart = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `PAY-${Date.now().toString(36).toUpperCase()}-${randomPart}`;
}

import { config } from '../config.js';

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Evaluate coupon eligibility strictly on the server.
 */
export function evaluateCoupon(coupon, { subtotal, showId, now = new Date() }) {
  if (!coupon) {
    return { valid: false, reason: 'Coupon code not found.' };
  }
  if (!coupon.is_active) {
    return { valid: false, reason: 'This coupon is no longer active.' };
  }
  if (coupon.valid_from && new Date(coupon.valid_from) > now) {
    return { valid: false, reason: 'This coupon is not active yet.' };
  }
  if (coupon.valid_until && new Date(coupon.valid_until) < now) {
    return { valid: false, reason: 'This coupon has expired.' };
  }
  if (coupon.usage_limit != null && coupon.used_count >= coupon.usage_limit) {
    return { valid: false, reason: 'This coupon has reached its usage limit.' };
  }
  if (coupon.eligible_show_id != null && Number(coupon.eligible_show_id) !== Number(showId)) {
    return { valid: false, reason: 'This coupon is not applicable to the selected show.' };
  }
  if (subtotal < Number(coupon.min_order_amount || 0)) {
    return {
      valid: false,
      reason: `Minimum ticket subtotal of ₹${Number(coupon.min_order_amount).toFixed(0)} required for this coupon.`,
    };
  }

  let discount = 0;
  if (coupon.discount_type === 'PERCENT') {
    discount = subtotal * (Number(coupon.discount_value) / 100);
    if (coupon.max_discount != null) {
      discount = Math.min(discount, Number(coupon.max_discount));
    }
  } else {
    discount = Number(coupon.discount_value);
  }
  discount = roundMoney(Math.min(discount, subtotal));

  return {
    valid: true,
    discount,
    code: coupon.code,
    description: coupon.description,
  };
}

/**
 * Server-authoritative price breakdown calculator.
 */
export function calculatePriceBreakdown({ seatPrices, coupon = null, showId = null, now = new Date() }) {
  const quantity = seatPrices.length;
  const subtotal = roundMoney(seatPrices.reduce((sum, p) => sum + Number(p), 0));
  const convenienceFee = roundMoney(quantity * config.convenienceFeePerTicket);
  const tax = roundMoney(convenienceFee * config.taxRate);

  let discount = 0;
  let couponResult = null;
  if (coupon) {
    couponResult = evaluateCoupon(coupon, { subtotal, showId, now });
    if (couponResult.valid) {
      discount = couponResult.discount;
    }
  }

  const totalAmount = roundMoney(Math.max(0, subtotal + convenienceFee + tax - discount));

  return {
    quantity,
    subtotal,
    convenienceFee,
    tax,
    discount,
    totalAmount,
    couponCode: couponResult?.valid ? couponResult.code : null,
    couponError: couponResult && !couponResult.valid ? couponResult.reason : null,
    taxRate: config.taxRate,
    convenienceFeePerTicket: config.convenienceFeePerTicket,
  };
}

/**
 * Calculate cancellation eligibility and refund amount.
 */
export function calculateCancellationPolicy({ booking, showStartTime, now = new Date() }) {
  if (!booking) {
    return { eligible: false, reason: 'Booking not found.', refundAmount: 0, refundPercentage: 0 };
  }
  if (booking.status === 'CANCELLED') {
    return { eligible: false, reason: 'This booking has already been cancelled.', refundAmount: 0, refundPercentage: 0 };
  }
  if (booking.status !== 'CONFIRMED') {
    return { eligible: false, reason: 'Only confirmed bookings can be cancelled.', refundAmount: 0, refundPercentage: 0 };
  }

  const showDate = new Date(showStartTime);
  const msUntilShow = showDate.getTime() - now.getTime();
  const minutesUntilShow = msUntilShow / (1000 * 60);

  if (minutesUntilShow < config.cancellationWindowMinutes) {
    const hours = (config.cancellationWindowMinutes / 60).toFixed(config.cancellationWindowMinutes % 60 === 0 ? 0 : 1);
    return {
      eligible: false,
      reason: `Cancellation is only permitted at least ${hours} hour(s) before showtime.`,
      minutesUntilShow: Math.max(0, Math.round(minutesUntilShow)),
      cancellationWindowMinutes: config.cancellationWindowMinutes,
      refundAmount: 0,
      refundPercentage: 0,
    };
  }

  const refundableBase = Number(booking.subtotal || booking.total_amount) - Number(booking.discount_amount || 0);
  const refundAmount = roundMoney(Math.max(0, refundableBase * config.refundPercentage));

  return {
    eligible: true,
    reason: null,
    minutesUntilShow: Math.round(minutesUntilShow),
    cancellationWindowMinutes: config.cancellationWindowMinutes,
    refundPercentage: config.refundPercentage,
    refundAmount,
    policySummary: `Cancel at least ${config.cancellationWindowMinutes / 60} hours before showtime for an ${Math.round(config.refundPercentage * 100)}% refund on ticket value (convenience fees and taxes are non-refundable).`,
  };
}

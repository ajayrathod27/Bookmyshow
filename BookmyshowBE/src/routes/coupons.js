import { Router } from 'express';
import { z } from 'zod';
import { evaluateCoupon } from '../utils/pricing.js';

const router = Router();

const validateSchema = z.object({
  code: z.string().trim().min(1, 'Please enter a coupon code.').max(40),
  subtotal: z.number().nonnegative(),
  showId: z.number().int().positive().optional(),
});

router.post('/validate', async (req, res, next) => {
  try {
    const data = validateSchema.parse(req.body);
    const db = req.app.locals.db;
    const coupon = await db.get('SELECT * FROM coupons WHERE UPPER(code) = ?', [data.code.toUpperCase()]);
    const result = evaluateCoupon(coupon, {
      subtotal: data.subtotal,
      showId: data.showId ?? null,
    });
    if (!result.valid) {
      return res.status(400).json({ valid: false, error: result.reason });
    }
    res.json({
      valid: true,
      code: result.code,
      description: result.description,
      discount: result.discount,
    });
  } catch (err) {
    next(err);
  }
});

// List public active coupons as helpful hints in checkout UI
router.get('/available', async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const nowIso = new Date().toISOString();
    const coupons = await db.all(
      `SELECT code, description, min_order_amount, discount_type, discount_value, max_discount
       FROM coupons
       WHERE is_active = 1
         AND (valid_from IS NULL OR valid_from <= ?)
         AND (valid_until IS NULL OR valid_until >= ?)
         AND (usage_limit IS NULL OR used_count < usage_limit)
       ORDER BY min_order_amount ASC`,
      [nowIso, nowIso]
    );
    res.json({ coupons });
  } catch (err) {
    next(err);
  }
});

export default router;

# CinePulse — Movie Ticket Booking Application

An independent full-stack movie-ticket booking project inspired by BookMyShow, built from [prod.md](prod.md), [rules.md](rules.md), and [ui.md](ui.md).

## Project Structure

- **`BookmyshowBE/`** — Node.js + Express REST API + SQLite (`sql.js`) database with automatic schema creation, seed data, seat locking, idempotent sandbox payments, coupon validation, cancellation/refund policy, audit logging, rate limits, and automated tests.
- **`BookmyshowFE/`** — React 18 + Vite + React Router frontend with accessible, responsive UI implementing all 9 screens (Home/Listing, Movie Details, Theatres & Showtimes, Seat Selection, Checkout & Payment, Digital Ticket with QR, My Bookings, Sign In, Register).

## Quick Start

### 1. Backend (`BookmyshowBE`)

```bash
cd BookmyshowBE
npm install
npm start
```

The API starts on `http://localhost:4000` and automatically creates & seeds `data/cinepulse.db` on first boot.

Copy `.env.example` to `.env` to customize:
- `SEAT_LOCK_MINUTES` (default: `10`)
- `CONVENIENCE_FEE_PER_TICKET` (default: `30`)
- `TAX_RATE` (default: `0.18`)
- `CANCELLATION_WINDOW_MINUTES` (default: `120`)
- `REFUND_PERCENTAGE` (default: `0.80`)

Run backend automated tests:

```bash
cd BookmyshowBE
npm test
```

### 2. Frontend (`BookmyshowFE`)

```bash
cd BookmyshowFE
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://localhost:4000`.

Build for production:

```bash
cd BookmyshowFE
npm run build
```

## Demo Credentials & Sample Coupons

- **Demo User:** `demo@cinepulse.example` / `Demo@1234`
- **Coupons:**
  - `WELCOME100` — Flat ₹100 off on bookings above ₹350
  - `CINE20` — 20% off up to ₹150 on ticket subtotal
  - `EXPIRED50` — Expired coupon (for testing rejection)

## Sandbox Payment

Checkout uses a clearly labelled **Payment Sandbox** allowing you to simulate either a **Successful** or **Failed** payment outcome with idempotency protection.

# BookMyShow Project Rules

## 1. Purpose

These rules define the business logic and functional constraints for a
movie-ticket booking application inspired by BookMyShow. This is a
sample project specification, not an official BookMyShow document.

## 2. User Accounts

-   Users may browse movies and showtimes without signing in.
-   Users must sign in or provide the required contact details before
    completing a booking.
-   Validate email addresses and phone numbers before using them for
    booking communication.
-   Never store passwords in plain text. Use a secure password-hashing
    mechanism.

## 3. Movie and Theatre Discovery

-   Users can search movies by title.
-   Users can filter movies by city, language, genre, and format where
    those options are available.
-   Show only theatres and showtimes configured as active.
-   Display movie title, language, duration, certificate, and other
    available details accurately.

## 4. Showtimes and Seat Availability

-   A showtime belongs to one movie, one theatre screen, and one
    scheduled time.
-   Seat availability must be checked again when the user proceeds to
    payment.
-   Temporarily lock selected seats during checkout for a configured
    period.
-   Release locked seats automatically when the lock expires or the
    booking is abandoned.
-   A seat must never be confirmed for more than one booking for the
    same show.
-   The server is the source of truth for seat availability; do not rely
    only on browser state.

## 5. Pricing

-   Calculate ticket price from the selected show, seat category,
    quantity, applicable taxes, and fees.
-   Show a clear price breakdown before payment.
-   Apply a coupon only when its validity, usage limit, eligible show,
    and minimum order conditions pass.
-   Recalculate the final amount on the server before creating the
    payment request.

## 6. Booking and Payment

-   Create a booking in a pending state before initiating payment.
-   Confirm a booking only after receiving and verifying a successful
    payment result.
-   Verify payment callbacks or webhooks securely; do not trust a
    client-side success message.
-   Use an idempotency key or equivalent protection to prevent duplicate
    payment processing.
-   If payment fails or times out, show the booking/payment status and
    release seats according to the configured policy.
-   Never expose payment credentials or sensitive transaction data in
    logs.

## 7. Ticket and Notifications

-   Generate a unique booking reference after confirmation.
-   Generate a ticket/QR code only for a confirmed booking.
-   Ticket details must include movie, theatre, screen, showtime, seats,
    and booking reference.
-   Send confirmation through the configured channels (email, SMS, or
    messaging provider).
-   Do not expose a ticket QR code to unauthorised users.

## 8. Cancellation and Refunds

-   Permit cancellation only when the booking and show are eligible
    under the configured policy.
-   Display cancellation terms before the user confirms cancellation.
-   Calculate refunds using the applicable policy and show the amount
    before confirmation where possible.
-   Track refund status separately from booking status.

## 9. Security and Privacy

-   Enforce authentication and authorization on protected endpoints.
-   Validate and sanitize all user input on the server.
-   Use HTTPS in deployed environments.
-   Apply rate limits to login, search, booking, and payment-sensitive
    endpoints.
-   Store only personal data needed for the service and restrict access
    to it.
-   Do not include secrets, API keys, or personal data in source
    control.

## 10. Reliability and Audit

-   Record important state changes: seat lock, booking creation, payment
    result, confirmation, cancellation, and refund.
-   Use consistent timestamps and a configured timezone.
-   Handle retries safely for payment and notification operations.
-   Show clear, actionable error messages without exposing internal
    stack traces.

## 11. Non-Functional Expectations

-   Keep search and movie-detail pages responsive under normal project
    load.
-   Make seat selection usable on mobile and desktop.
-   Support keyboard navigation and accessible labels for interactive
    controls.
-   Add automated tests for booking conflicts, payment outcomes, and
    cancellation rules.

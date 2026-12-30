# BookMyShow UI Requirements

## 1. Design Direction

Create a modern movie-ticket booking interface inspired by common
cinema-booking patterns. Use original branding and assets; do not copy
BookMyShow logos, proprietary artwork, or exact screen designs.

## 2. Visual System

-   Primary brand colour: deep red (suggested: #E53935).
-   Main background: light neutral grey or white.
-   Primary text: dark charcoal.
-   Secondary text: medium grey.
-   Use consistent spacing, rounded cards, clear typography, and visible
    focus states.
-   Use supplied or licensed movie posters; provide a fallback when an
    image is unavailable.
-   Maintain sufficient colour contrast. Never communicate seat status
    by colour alone; include labels or symbols.

## 3. Global Layout

### Header

-   Brand/logo area using the project's own name and logo.
-   City selector.
-   Search field.
-   Sign in / account menu.
-   Booking access from the account menu.

### Footer

-   About the project.
-   Help / contact placeholder.
-   Terms and privacy links.
-   Copyright notice for the independent project.

## 4. Screen Requirements

### 4.1 Home / Movie Listing

-   Header with city selector and movie search.
-   Featured movie/banner area (optional).
-   Movie cards with poster, title, language, genre, and
    rating/certificate when available.
-   Filters for language, genre, and format where supported.
-   Clear empty and loading states.

### 4.2 Movie Details

-   Movie poster or hero image.
-   Title, language, duration, genre, certificate, and synopsis.
-   Cast and crew section when data is available.
-   Date selector for showtimes.
-   Primary "Book Tickets" or "View Showtimes" action.

### 4.3 Theatre and Showtime Selection

-   Selected movie summary.
-   Date selector.
-   List of theatres with name and location.
-   Showtimes displayed as clearly labelled selectable controls.
-   Show format and price information where available.
-   Empty state if no shows are available for the chosen date.

### 4.4 Seat Selection

-   Screen indicator at the top of the seat map.
-   Seat rows with row labels and seat numbers.
-   Legend: Available, Selected, Booked, and Temporarily Held.
-   Seat category and price labels.
-   Sticky or clearly visible booking summary showing selected seats and
    total.
-   Continue button disabled until at least one valid seat is selected.
-   Refresh availability and explain conflicts if a seat becomes
    unavailable.

### 4.5 Checkout and Payment

-   Booking summary: movie, theatre, showtime, and seats.
-   Itemised price breakdown.
-   Coupon input and apply action if coupons are enabled.
-   Payment method choices supported by the backend.
-   Clear pending, success, and failure states.
-   Prevent repeated submission while a payment request is processing.

### 4.6 Booking Confirmation

-   Success state with booking reference.
-   QR code or barcode for confirmed tickets only.
-   Movie, theatre, screen, date, time, and seat details.
-   Actions to view booking history or return home.

### 4.7 My Bookings

-   List upcoming and past bookings.
-   Each booking shows movie, showtime, theatre, seat numbers, and
    status.
-   Open ticket action for confirmed bookings.
-   Cancel action only when cancellation is permitted.

### 4.8 Sign In / Registration

-   Simple forms for required account fields.
-   Inline validation and clear error messages.
-   Password visibility control.
-   Accessible labels and keyboard navigation.

## 5. Interaction and State Rules

-   Buttons must show hover, focus, disabled, and loading states.
-   Form errors appear near the relevant field.
-   Confirm destructive actions, such as cancellation, before
    proceeding.
-   Show a clear message when a request fails and provide a safe retry
    where possible.
-   Do not show a successful booking screen until the backend confirms
    payment and booking.
-   Seat state must be refreshed from the backend when a conflict
    occurs.

## 6. Responsive Behaviour

-   Desktop: use a centred content area with multi-column movie cards
    where space permits.
-   Tablet: reduce grid columns and preserve readable controls.
-   Mobile: use a single-column layout, touch-friendly controls, and a
    compact header.
-   Seat selection must support horizontal scrolling or another usable
    mobile layout without making seat labels unreadable.
-   Keep the checkout summary accessible on small screens.

## 7. Accessibility

-   Use semantic headings and form labels.
-   Ensure all actions are keyboard accessible.
-   Provide visible keyboard focus.
-   Add meaningful alternative text to movie posters.
-   Provide text labels for seat states and status messages.
-   Respect reduced-motion preferences.
-   Do not rely on colour alone to convey availability or errors.

## 8. Reusable UI Components

-   Header and city selector.
-   Search input.
-   Movie card.
-   Filter chips / dropdowns.
-   Date selector.
-   Theatre card.
-   Showtime button.
-   Seat map and seat tile.
-   Price summary.
-   Coupon input.
-   Payment method selector.
-   Booking status badge.
-   Ticket card / QR code panel.
-   Modal / confirmation dialog.
-   Toast / inline alert.
-   Loading skeleton and empty state.

## 9. UI Quality Checklist

-   [ ] Navigation works on desktop and mobile.
-   [ ] Search, filters, and date selection update displayed results.
-   [ ] Seat states are distinguishable and labelled.
-   [ ] Selected seats and price summary stay in sync.
-   [ ] Invalid actions are prevented or explained.
-   [ ] Loading, empty, error, and success states are implemented.
-   [ ] Forms have validation and accessible labels.
-   [ ] Booking confirmation reflects verified backend status.

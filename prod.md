# BookMyShow Product Requirements Document (PRD)

## 1. Product Overview

Build a web application for discovering movies, viewing cinema
showtimes, selecting seats, and booking tickets online. The project uses
BookMyShow as a product reference; it is an independent sample
specification and is not affiliated with BookMyShow.

## 2. Problem Statement

Moviegoers need a convenient way to find movies and showtimes, compare
nearby theatres, choose seats, pay online, and access their tickets.

## 3. Goals

-   Let users discover currently listed movies.
-   Let users find theatres and showtimes for a selected city and date.
-   Let users view real-time seat availability and select seats.
-   Provide a secure checkout and clear booking status.
-   Provide digital ticket details after successful payment.

## 4. Target Users

-   Moviegoers looking for a movie and convenient showtime.
-   Users who prefer choosing seats before arriving at the theatre.
-   Users who want to manage bookings and view ticket details online.

## 5. Scope

### In Scope (MVP)

1.  City selection.
2.  Movie listing and movie search.
3.  Movie detail page.
4.  Theatre and showtime listing.
5.  Seat layout and seat selection.
6.  Price summary and optional coupon field.
7.  Checkout and payment-provider integration or a clearly labelled
    payment sandbox.
8.  Booking confirmation and digital ticket.
9.  User booking history.
10. Basic cancellation flow governed by configurable rules.

### Out of Scope (Initial Release)

-   Food and beverage ordering.
-   Loyalty programmes and subscriptions.
-   Group booking and split payments.
-   Live streaming or movie rentals.
-   Advanced recommendations and social features.
-   Theatre-owner management portal, unless added as a separate phase.

## 6. Core User Stories

  -----------------------------------------------------------------------
  ID                      User story              Priority
  ----------------------- ----------------------- -----------------------
  US-01                   As a visitor, I want to Must
                          choose my city so that  
                          I can see relevant      
                          movies and theatres.    

  US-02                   As a user, I want to    Must
                          search movies by title  
                          so that I can quickly   
                          find a movie.           

  US-03                   As a user, I want to    Must
                          view movie details so   
                          that I can decide       
                          whether to watch it.    

  US-04                   As a user, I want to    Must
                          view theatres and       
                          showtimes so that I can 
                          choose a convenient     
                          option.                 

  US-05                   As a user, I want to    Must
                          view seat availability  
                          so that I can select    
                          available seats.        

  US-06                   As a user, I want to    Must
                          see the total price     
                          before paying so that I 
                          understand the charges. 

  US-07                   As a user, I want to    Must
                          pay securely so that I  
                          can complete my         
                          booking.                

  US-08                   As a user, I want to    Must
                          receive a confirmed     
                          ticket with a booking   
                          reference so that I can 
                          enter the theatre.      

  US-09                   As a user, I want to    Should
                          view my bookings so     
                          that I can access       
                          ticket details later.   

  US-10                   As a user, I want to    Should
                          cancel an eligible      
                          booking so that I can   
                          request a refund under  
                          the policy.             
  -----------------------------------------------------------------------

## 7. Functional Requirements

### FR-01: City Selection

-   The user can select a supported city.
-   The selected city is displayed in the application header.
-   Movie and theatre listings are filtered by the selected city.

### FR-02: Movie Discovery

-   Display active movies with poster, title, language, genre, and
    rating/certificate when available.
-   Search should return matching movie titles.
-   Selecting a movie opens its detail page.

### FR-03: Movie Details

-   Display synopsis, cast, duration, language, genre, certificate, and
    available formats when data exists.
-   Provide a clear action to view showtimes.

### FR-04: Theatre and Showtime

-   List theatres offering the selected movie in the chosen city and
    date.
-   Display showtime, format, and starting price where available.
-   Prevent booking of expired or inactive showtimes.

### FR-05: Seat Selection

-   Display the screen orientation and seat layout.
-   Visually distinguish available, selected, locked, and booked seats.
-   Prevent selection of unavailable seats.
-   Show selected seat numbers and a live price summary.
-   Revalidate and lock seats on the server before checkout.

### FR-06: Checkout and Payment

-   Display ticket price, taxes, convenience fee, discount, and payable
    total as applicable.
-   Allow the user to choose a supported payment method.
-   Display pending, successful, or failed payment status.
-   Confirm the booking only after verified payment success.

### FR-07: Ticket

-   Generate a unique booking reference for confirmed bookings.
-   Display movie, theatre, screen, date, time, seat numbers, and
    QR/barcode.
-   Allow the user to reopen the ticket from booking history.

### FR-08: Booking History and Cancellation

-   Show bookings associated with the signed-in user.
-   Show booking status and ticket details.
-   Allow cancellation only when permitted by the configured
    cancellation policy.
-   Show refund status when a refund is applicable.

## 8. Key Acceptance Criteria

### Movie search

-   Given the user is on the movie listing page, when they enter a movie
    title, then matching active movies are displayed.
-   Given there are no matches, when the search completes, then a
    helpful empty state is displayed.

### Seat selection

-   Given a seat is available, when the user selects it, then it is
    added to the selected-seat summary.
-   Given a seat is booked or locked by another user, when the user
    attempts to select it, then selection is rejected and availability
    is refreshed.
-   Given the user proceeds to checkout, when the server validates the
    seats, then the seats are locked for the configured checkout
    duration.

### Payment and confirmation

-   Given payment is verified as successful, when the payment result is
    processed, then the booking becomes confirmed and a ticket is
    generated.
-   Given payment fails, when the result is processed, then the booking
    is not confirmed and the user sees the payment status.
-   Given the same payment notification is received more than once, when
    it is processed, then the booking is not duplicated.

### Cancellation

-   Given a booking is eligible for cancellation, when the user confirms
    cancellation, then the booking status is updated and the refund
    process is initiated according to policy.
-   Given a booking is not eligible, when the user attempts
    cancellation, then the system explains that cancellation is
    unavailable.

## 9. Main Screens

1.  Home / city selection.
2.  Movie listing and search.
3.  Movie details.
4.  Theatre and showtime selection.
5.  Seat selection.
6.  Checkout and payment.
7.  Booking confirmation / ticket.
8.  My bookings.
9.  Login / registration.

## 10. Data Entities

-   User: id, name, email, phone, password_hash.
-   City: id, name, state.
-   Movie: id, title, synopsis, language, genre, duration, certificate,
    poster_url, status.
-   Theatre: id, name, address, city_id.
-   Screen: id, theatre_id, name.
-   Seat: id, screen_id, row, number, category.
-   Show: id, movie_id, screen_id, start_time, format, status.
-   ShowSeat: id, show_id, seat_id, price, status, lock_expiry.
-   Booking: id, user_id, show_id, booking_reference, status,
    total_amount.
-   BookingSeat: booking_id, show_seat_id, price.
-   Payment: id, booking_id, provider_reference, amount, status.
-   Refund: id, booking_id, amount, status.

## 11. Non-Functional Requirements

-   Security: authentication, authorization, secure payment
    verification, and protection of personal data.
-   Performance: common browsing actions should feel responsive under
    expected MVP traffic.
-   Consistency: prevent double booking through server-side transactions
    and appropriate database constraints.
-   Availability: show useful status messages when services are
    unavailable.
-   Accessibility: provide readable contrast, keyboard access, and
    accessible control labels.
-   Maintainability: separate UI, business logic, and data-access
    responsibilities.

## 12. Success Metrics

-   Movie search-to-detail conversion.
-   Showtime-to-seat-selection conversion.
-   Successful booking completion rate.
-   Payment failure rate.
-   Seat-conflict rate.
-   Booking confirmation delivery success rate.

## 13. Assumptions and Open Decisions

-   City, movie, theatre, show, and pricing data are supplied by seed
    data or an authorised data source.
-   Payment integration uses a provider sandbox during development.
-   Cancellation windows, convenience fees, taxes, seat-lock duration,
    and refund rules are configurable and must be confirmed before
    production.
-   Authentication method and notification providers are implementation
    decisions.

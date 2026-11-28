---
id: T30
title: Bookings schema and POST /api/bookings
phase: 3-bookings
depends_on: [T02, T10]
gates: []
locks: [db-schema]
executor: claude
size: M
---
# T30 — Bookings backend

## Goal
A trip-planner submission becomes a booking request that staff can act on. This is the "Bookings" area of the
admin mock-up.

## Scope
1. **Schema** in `src/schema/bookings.ts`, then migration `<n>_T30_bookings`.
   - Enums:
     - `booking_status`: `new | contacted | confirmed | cancelled`
     - `trip_direction`: `inbound | outbound`
     - `contact_channel`: `email | whatsapp | phone`
   - `bookings` columns:
     - Identity: `id uuid pk`, `code text unique` (`BK-XXXXXXXX`), `status default 'new'`, `direction`.
     - Trip: `tour_id → tours on delete set null`, `tour_name text null` (snapshot), `departure_id → departures on
       delete set null`, `destination text null`, `date_from date null`, `date_to date null`,
       `dates_flexible bool not null`, `adults int check 1..50`, `children int check 0..50`,
       `interests text[] default '{}'`, `notes text default ''`, `gift bool default false`.
     - Contact: `contact_name`, `contact_email`, `contact_phone null`, `preferred_channel contact_channel default
       'email'`.
     - Gear: `gear jsonb default '[]'`, a snapshot of `{ gearId, name, quantity, unitPriceCents }` for reference
       only. Gear is bought through checkout.
     - Staff fields: `staff_notes text default ''`, `created_at`, `updated_at`, `status_changed_at`,
       `status_changed_by text null`.
   - Database checks:
     - outbound requires `destination`
     - `date_to >= date_from`
     - not flexible requires `date_from`
2. **DB functions** in `packages/db/src/bookings.ts`:
   - `createBooking(input)`. It snapshots `tour_name` and the gear names and prices from the database, not from
     the client.
   - `listBookings({ status, cursor })`, `countBookingsByStatus()` and `getBookingByCode(code)`.
   - `updateBooking(code, { status?, staffNotes? }, userId)`. Departure seat logic goes in T32.
3. **Route.** `POST /api/bookings` in the web API, with a zod schema:
   - `tourSlug?` must be published.
   - `departureId?` must belong to that tour and be upcoming.
   - Text limits as in T20, with `contact_phone` required when `preferred_channel` is not `email`.
   - Respond `201 { reference: "BK-…", status: "new" }`.
4. **Tests.** Validation, the snapshots, the database checks, and code format.

## Acceptance criteria
- [ ] The migration applies cleanly to the database.
- [ ] Bookings referencing a draft tour or another tour's departure are rejected with 422.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn workspace @cirrus/db db:generate --name T30_bookings && yarn workspace @cirrus/db db:migrate
yarn build && yarn check-types && yarn lint && yarn test
```
After merge: gate H5.

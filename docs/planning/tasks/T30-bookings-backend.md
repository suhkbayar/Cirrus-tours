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

## Ownership
- `packages/db/src/schema/bookings.ts` (new) and `packages/db/src/schema/index.ts` (one export line): the schema
  allowlist for this session
- `packages/db/src/bookings.ts` and `packages/db/src/bookings.test.ts` (new), and `packages/db/src/types.ts`
  (the `BookingRequest` and `BookingConfirmation` types) and `packages/db/src/index.ts` (one export line)
- `apps/web/server/routes/bookings.ts` and `apps/web/server/routes/bookings.test.ts` (new), and
  `apps/web/server/routes/index.ts` (one registrar line)

Nothing under `apps/web/src/**` (T31) or `apps/admin/**` (T32).

## Migrations and the database
The orchestrator generates and applies the migration itself. After the Claude track, and before every verify
pass, it runs:

```
yarn workspace @cirrus/db db:generate --name T30_bookings
yarn workspace @cirrus/db db:migrate
```

- You write only the Drizzle schema in TypeScript. Do not run `db:generate`, `db:migrate`, `db:push` or
  `drizzle-kit`.
- Never write, edit or delete anything under `packages/db/drizzle/`, and do not list those files in your plan.
- The migration is applied to the single pre-launch database (decisions.md → Mode). The DB tests run against it
  after that. Tests create rows with unique values and delete exactly those rows.
- Do not read or print `packages/db/.env` or `DATABASE_URL`.
- Every check in the scope must be expressible in Drizzle, so the generated SQL needs no hand edits.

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

## Verification
The orchestrator runs the migration steps above first. Then each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn workspace @cirrus/db test
yarn build
yarn check-types
yarn lint
yarn test
```

STATUS: DONE

# T30 verify: bookings schema, DB functions, `POST /api/bookings`

Verifier ran from the repo root on 2026-12-01. No source files were changed. The migration `0004_T30_bookings` was already generated and applied by the orchestrator.

## Gates (all run by me, all exit 0)
- `yarn install --frozen-lockfile` passes ("Already up-to-date").
- `yarn workspace @cirrus/db test` passes: 6 files, 161/161, none skipped. `bookings.test.ts` therefore ran against the migrated database.
- `yarn build` passes, 5/5 tasks.
- `yarn check-types` passes, 7/7 tasks.
- `yarn lint` passes, 2/2 tasks.
- `yarn test` passes, 7/7 tasks.
  - Admin: 112 passed, 5 skipped.
  - `@cirrus/web` run alone: 11 files, 138 tests, which includes the 58 booking route tests.

## Acceptance criteria
1. **The migration applies cleanly.** `0004_T30_bookings.sql` (and its journal entry) match `schema/bookings.ts`.
   - Three enums, the `bookings` table, five named checks (`bookings_adults_check`, `bookings_children_check`, `bookings_outbound_destination_check`, `bookings_dates_order_check`, `bookings_dates_required_check`), two FKs with `ON DELETE set null`, a unique code, and three indexes.
   - The DB tests ran against the migrated database, so it is applied.
   - I did not touch `packages/db/drizzle/`.
2. **A booking for a draft tour or another tour's departure gets 422.**
   - `createBooking` (`packages/db/src/bookings.ts`) resolves the slug only for `status = 'published'`.
   - It requires `departures.tour_id = tour.id` and `start_date >= current_date`.
   - Any rejection throws `BookingInputError(fields)`.
   - The route maps it to `HttpError(422, 'BOOKING_INVALID', …, fields)`.
   - DB tests cover: a draft tour, an unknown tour, another tour's departure, a past departure, an unknown departure, a departure with no tour, and unknown or inactive gear. Each one asserts nothing was stored.
   - Route tests cover the 422 mapping, and that the error body does not echo submitted values.
3. **Root `build`, `check-types`, `lint` and `test` pass.** See the gate results above.

## Scope and contract
- **Snapshots come from the database.** `tour_name` is `tours.name_en`. Gear is stored as `{gearId, name, quantity, unitPriceCents}` from `getGearByIds`. `BookingRequest.gear` is `{id, quantity}` only. A DB test sends a lying name and price and checks the stored values.
- **Staff functions.** `listBookings` uses a keyset cursor, 25 per page. `countBookingsByStatus` and `getBookingByCode` exist. `updateBooking` is one UPDATE; `status_changed_at` and `status_changed_by` move only on a real status change, via a SQL `CASE`. It has no seat logic and no transition rules, which is T32's job. `bookingListQuerySchema` and `bookingUpdateSchema` are exported.
- **Route.**
  - `POST /api/bookings` returns `201 {reference, status:'new'}` with `cache-control: no-store`. The response never repeats contact details.
  - `contact.phone` is required when `preferredChannel` is not `email`.
  - Limits follow T20. Past dates are rejected using the Asia/Ulaanbaatar day.
  - Outbound requires a destination and forbids a tour or departure.
- **Ownership.** The shared files carry one line each: `schema/index.ts` (export), `index.ts` (export), `routes/index.ts` (registrar). The `types.ts` diff only adds the two booking types. Nothing under `apps/web/src` or `apps/admin` was changed by T30.
- **Decisions.** Five T30 blocks are in `docs/planning/AUTONOMOUS-DECISIONS.md`: where target validation lives, past dates, text limits and defaults, no seat check or transition rules, and no code-collision retry. The format is correct.

## Findings (all non-blocking)
1. `createBooking` does not reject `tourSlug` or `departureId` on an outbound direction. Only the route schema does. A future direct caller could create an outbound booking tied to a tour.
2. The DB layer compares departures with the database's `current_date`, while the route uses the Ulaanbaatar day. This is the same approach as `catalog.ts`. It can differ for a few hours a day at the edge.
3. The route does not check that `dateFrom` is near the chosen departure's `start_date`. The task does not ask for it.
4. `contact.email` is trimmed but not lower-cased.
5. DB tests insert temporary published `test-t30-<uuid>` tours, departures and gear into the single live pre-launch database. They are deleted by id in `afterAll`. A crash mid-run would leave them visible in `/api/catalog`. I did not query for leftovers, because that needs the database URL.
6. `packages/db` tests are excluded from `tsc`, so check-types does not type-check `bookings.test.ts` (already noted in earlier decisions).
7. The T40 departure-delete guard (`seats_taken = 0`) still does not look at bookings. This is correct for T30, since seat logic belongs to T32, but T32 should revisit it.
8. There is no retry on a booking-code collision (about 1e12 codes; same as orders).

## Graph reconcile: NOT DONE (tooling)
- `mcp__phi-memory__add_observations` was denied by a hook: "not on the allow list for unattended runs". I therefore wrote nothing to the graph, and left `confidence.jsonl` unchanged so the two stay in sync. Row 100 is still correct for what it describes.
- **Ask first / follow-up for the orchestrator.** Add these observations to `Decision: Cirrus db schema modules and DB test harness`, then update its `confidence.jsonl` row (add `code:packages/db/src/schema/bookings.ts`, `code:packages/db/src/bookings.ts`, `code:packages/db/src/bookings.test.ts`, `code:apps/web/server/routes/bookings.ts`):
  - T30 verified 2026-12-01 (DONE). The `bookings` table, three enums, five named checks and three indexes match migration `0004_T30_bookings`. DB tests 161/161. Root build, check-types, lint and test pass.
  - `createBooking` reads `tour_name` and the gear name and price from the database and collects rejections in `BookingInputError.fields` (`tourSlug`, `departureId`, `gear.N`). `updateBooking` moves `status_changed_at` and `status_changed_by` only on a real change. The route is `POST /api/bookings`, returning 201 `{reference, status:'new'}`; the error maps to 422 `BOOKING_INVALID`.
  - Minor: `createBooking` itself accepts a `tourSlug` with outbound (only the route forbids it). DB tests create temporary published tours in the live database.

## What remains
- Nothing blocks T30.
- T31 (web UI) and T32 (admin bookings and seat logic) can build on the exported types and functions.

## How are the db tests kept out of the `tsc` build output?
- Options: (a) `exclude` in `packages/db/tsconfig.json`; (b) a new `tsconfig.build.json` used by the `build` script.
- Chosen: (a), `exclude: ["src/test/**", "src/**/*.test.ts"]`.
- Reason: `tsconfig.build.json` is not in T04's ownership list. The cost is that `check-types` (`tsc --noEmit`) does not type-check the tests either. Reversible by adding the build tsconfig later.
- Files: packages/db/tsconfig.json

## Which vitest version does `packages/db` use?
- Options: `vitest@^5.1.2` (same range as `packages/server`); a newer or older range.
- Chosen: `vitest@^5.1.2`.
- Reason: the task says the same version as `packages/server`. The same range reuses the existing `yarn.lock` entry, so the lockfile did not change.
- Files: packages/db/package.json, yarn.lock

## How does `afterResponse` behave outside Vercel, and on rejection? (T06)
- Options: call `waitUntil` always (it silently does nothing outside Vercel, so the promise is not awaited); detect the Vercel request context and otherwise await; let rejections propagate.
- Chosen: detect the context through `Symbol.for("@vercel/request-context")` (the symbol `@vercel/functions` reads). On Vercel use `waitUntil`; otherwise, or if it throws, await the promise. Rejections are always swallowed, so no unhandled rejection escapes. `sendEmail`'s `to` accepts `string | string[]`.
- Reason: the task says "outside Vercel it simply awaits". The installed `waitUntil` is a silent no-op there. Callers who need the error catch it before passing the promise in. Both choices are reversible.
- Files: packages/email/src/after-response.ts, packages/email/src/send.ts

## Is `photo` nullable in `TourDTO` and `ItineraryStopDTO`? (T10)
- Options: `photo: PhotoDTO` (hide or fail tours without photos); `photo: PhotoDTO | null`.
- Chosen: `PhotoDTO | null`. The cover is `tour_photos` position 0, and a day's photo is its linked `photo_id`.
- Reason: a published tour with no photo yet (or a day whose photo was deleted, `on delete set null`) must not vanish silently. The old static `Tour` stays assignable to the base fields.
- Files: packages/db/src/types.ts, packages/db/src/catalog.ts

## Where does the type-level DTO check live? (T10)
- Options: a db test (cannot import web code, and `packages/db` tests are not type-checked); a web test.
- Chosen: `apps/web/src/catalog-dto.test.ts`. It maps `tours[0]` and `gear[0]` onto `Pick<TourDTO, …>` and `Pick<GearItemDTO, …>`, so `tsc` in web `build` and `check-types` enforces it.
- Reason: web tests are type-checked, db tests are not. The file is outside T10's ownership list but is a new test file that touches nothing existing.
- Files: apps/web/src/catalog-dto.test.ts

## How are tour photos and days reordered, given no deferrable unique constraint? (T10)
- Options: deferrable unique constraint (needs hand-edited SQL); plain unique index and a documented two-step reorder.
- Chosen: plain `uniqueIndex` on `(tour_id, position)` for `tour_photos` and `tour_days`. The note in `catalog.ts` says to move rows out of range (`position + 1000`) and then set the final positions, in one `db.batch`.
- Reason: the task requires a schema that Drizzle can express, with no hand edits to the generated SQL.
- Files: packages/db/src/schema/catalog.ts, packages/db/src/catalog.ts

## Which date does "upcoming departure" use? (T10)
- Options: `current_date` in the database session (UTC on Neon); a date computed in Node or in the Ulaanbaatar timezone.
- Chosen: `current_date` in the query, as the task says. A departure is listed through its start day (UTC).
- Reason: one query and no client clock. Near midnight in Mongolia (UTC+8) the cut-off can differ by up to 8 hours. Reversible by passing a date parameter later.
- Files: packages/db/src/catalog.ts

## Nullability of gear flags and `sort_order`, and how are false flags exposed? (T10)
- Options: nullable flags/`sort_order` as the task text reads; `not null` with defaults.
- Chosen: `merch`, `essential` and `sort_order` are `not null` (defaults false, false, 0). `GearItemDTO` omits `merch`/`essential` when false, and omits `regions`/`seasons`/`interests` when null, like the old static data.
- Reason: a three-valued boolean and a null sort key add no meaning and make ordering unstable. Defaults mean a seed row that omits them still works.
- Files: packages/db/src/schema/catalog.ts, packages/db/src/catalog.ts

## How do the web's `regions` and `seasons` keep their literal ids after the move? (T10)
- Options: re-export `REGIONS` as is (drops location, photo and description); merge local details onto `REGIONS`.
- Chosen: `seasons = SEASONS`. `regions` spreads each `REGIONS[i]` with a local `regionDetails` map (`satisfies Record<RegionId, …>`), `as const`. `Planner.tsx` uses `INTERESTS`.
- Reason: `DestinationMap` and `gear.ts` depend on the literal region ids, and the location, photo and description are web-only content.
- Files: apps/web/src/travel.ts, apps/web/src/Planner.tsx

## Better Auth admin plugin, or `role` as an additional field? (T05)
- Options: the `admin` plugin (adds `role`, `banned`, and `/api/auth/admin/*` endpoints such as impersonation and set-role); plain `user.additionalFields`.
- Chosen: additional fields `role` (`owner` | `staff`, default `staff`) and `disabled` (default false), both `input: false`. A DB check constraint limits `role` to the two values.
- Reason: the plugin would expose a wide owner-level surface under `/api/auth` that the task does not need. Staff management has its own small routes. Verified with a probe that `update-user` rejects `role` (`FIELD_NOT_ALLOWED`).
- Files: packages/db/src/schema/auth.ts, apps/admin/api/auth.ts

## `disabled` instead of `banned`? (T05)
- Options: the plugin's `banned` column; an own `disabled` boolean.
- Chosen: `disabled`. It is enforced three ways: sign-in is refused with 403 `ACCOUNT_DISABLED` (a `session.create.before` hook, after the password check), `requireSession` treats a disabled user as signed out, and disabling deletes the user's sessions.
- Reason: the task text says "disable"; no plugin is used. The cookie cache is off so the check applies on the next request.
- Files: apps/admin/api/auth.ts, apps/admin/api/lib/session.ts, apps/admin/api/lib/users.ts

## Where does the signed-in user live: `context.user` or `context.locals.user`? (T05)
- Options: add `user` to `RouteContext` in `packages/server` (outside T05's ownership); keep it in the existing `context.locals`.
- Chosen: `requireSession` sets `context.locals.user` (`{ id, name, email, role }`), read through the typed accessor `currentUser(context)` from `api/lib/session.ts`.
- Reason: `packages/server` is not in the ownership list. Handlers get the same data. If a later task adds `context.user` to the toolkit, only `currentUser` has to change.
- Files: apps/admin/api/lib/session.ts

## Missing `BETTER_AUTH_SECRET`: crash on import or a request-time 503? (T05)
- Options: throw at import time; return `503 AUTH_NOT_CONFIGURED` per request with a server log.
- Chosen: `getAuth()` reads the env on each call. A missing secret, a secret shorter than 32 characters, or (in production only) a missing `BETTER_AUTH_URL` logs which variable is wrong (never its value) and throws `HttpError(503, 'AUTH_NOT_CONFIGURED')`. Outside production a missing URL is allowed (Better Auth infers it from the request).
- Reason: the task wants 503, never a 500 or a stack trace, until the secret is set. An import-time crash would give a 500 for every route, including the public health check.
- Files: apps/admin/api/auth.ts

## How is the last active owner protected on Neon HTTP? (T05)
- Options: read-then-write in application code; a transaction (not available on Neon HTTP); one guarded `UPDATE`.
- Chosen: one `UPDATE … WHERE id = :id AND (target is not an active owner OR another active owner exists)`. No row updated means 404 (unknown id) or 409 `LAST_OWNER`.
- Reason: no read-then-write gap for a single caller. Residual risk: two simultaneous demotions of two different owners, when exactly two owners exist, could both pass their check and leave none. An owner can still repair that with the `create-owner` script. Reversible by moving to a pooled/WebSocket driver with a transaction.
- Files: apps/admin/api/lib/users.ts

## What does `create-owner` do for an existing user? (T05)
- Options: always overwrite the password; keep it unless asked.
- Chosen: it sets `role = owner` and `disabled = false`, and keeps the existing password. It issues a new temporary password only with `--reset-password`, or when the user has no credential account. A reset also deletes that user's sessions.
- Reason: promoting someone must not silently lock them out or overwrite a password they chose.
- Files: apps/admin/scripts/create-owner.ts, apps/admin/api/lib/users.ts

## How is `/api/auth/*` mounted when the router has no wildcard routes? (T05)
- Options: add wildcard support to `packages/server` (outside ownership); register a prefix middleware.
- Chosen: `router.use('/api/auth', handler)`, where the handler returns Better Auth's Response. Prefix matching is segment-aware, and a returned Response skips route lookup.
- Reason: no change to the shared toolkit. Every method and sub-path reaches Better Auth, which answers its own 404s.
- Files: apps/admin/api/routes/auth.ts

## SQL and TypeScript names of the auth tables (T05)
- Options: `user`/`session`/… as TypeScript names; an `auth` prefix in TypeScript with Better Auth's SQL names.
- Chosen: `authUser`, `authSession`, `authAccount`, `authVerification`, `authRateLimit` in TypeScript; SQL tables `user`, `session`, `account`, `verification`, `rate_limit` (snake_case columns). The Drizzle adapter gets the mapping explicitly. `rate_limit.last_request` is a `bigint` in number mode (epoch ms), and the table has a text `id` as Better Auth's generator does.
- Reason: `user` is a likely domain word later (customers), and the explicit mapping keeps Better Auth's expectations. Better Auth's Drizzle adapter only uses transactions for MySQL, so Neon HTTP works.
- Files: packages/db/src/schema/auth.ts, apps/admin/api/auth.ts

## How do the admin DB tests find the database and avoid races? (T05)
- Options: export the db test helpers from `@cirrus/db`; a small copy in admin. Parallel or serial test files.
- Chosen: a copy in `apps/admin/api/test/db.ts` (`describeDb`, `uniqueEmail`, cleanup helpers). `vite.config.ts` loads `packages/db/.env` only in test mode, never overriding set variables, and sets fixed `BETTER_AUTH_*` test values. `fileParallelism` is off, and the last-owner tests skip themselves when a real active owner exists.
- Reason: the last-owner tests count all active owners in the shared pre-launch database. Tests never read `BETTER_AUTH_*` from a file.
- Files: apps/admin/api/test/db.ts, apps/admin/api/test/helpers.ts, apps/admin/vite.config.ts

## Where do unexpected files and edits land outside the ownership list? (T05)
- Options: leave `api/routes/health.test.ts` alone; update it.
- Chosen: updated its `@cirrus/db` mock to keep the real exports (`importOriginal`) and replace only `pingDb`. It is under `apps/admin/api/**`, which T05 owns.
- Reason: the entry now loads the auth tables when imported, and a mock that exports only `pingDb` made the import fail.
- Files: apps/admin/api/routes/health.test.ts

## Where does the catalog size test live, given that `catalog.test.ts` mocks `@cirrus/db`? (T12)
- Options: put the real-DB size test in `catalog.test.ts` (impossible, the mock is file-wide); add a query helper to `packages/db` (off limits); a separate test file without the mock.
- Chosen: `apps/web/api/routes/catalog.size.test.ts`, which calls the real `GET /api/catalog` and measures the body with `TextEncoder`. It skips itself when `DATABASE_URL` is not set. Before that check it tries `process.loadEnvFile` on `packages/db/.env` (try/catch, never overriding set variables, contents never read or printed), the same pattern as `packages/db/vitest.config.ts`.
- Reason: the task wants real queries for the size check and route tests with mocked DB functions. `packages/**` is outside T12's ownership. The file sits next to the route, under `apps/web/api/**`.
- Files: apps/web/api/routes/catalog.size.test.ts

## Do the existing web test mocks need changing once the entry imports the catalog routes? (T12)
- Options: switch the `@cirrus/db` mocks in `health.test.ts` and `api/index.test.ts` to `importOriginal` plus a `pingDb` override; leave them.
- Chosen: left them unchanged.
- Reason: `catalog.ts` only reads the query functions inside route handlers, so importing the entry works with a mock that exports only `pingDb`. Both files still pass.
- Files: apps/web/api/routes/health.test.ts, apps/web/api/index.test.ts

## Add `zod` to `packages/db/package.json`? (T07)
- Options: add `"zod": "^4.6.7"` to `@cirrus/db` (a file outside the T07 ownership list); re-declare the per-key schemas by hand; put the schemas in `packages/server` (also outside ownership).
- Chosen: add the dependency line.
- Reason: the task asks for a zod schema per key in `packages/db/src/settings.ts`, and `updateSettings` must validate. `yarn.lock` already has `zod@^4.6.7` (used by `@cirrus/server`), so `--frozen-lockfile` stays clean and nothing new is installed.
- Files: packages/db/package.json

## What does an empty string mean for a setting? (T07)
- Options: reject empty strings; treat them as "not set"; delete the row on empty.
- Chosen: every string setting accepts `""`, stored as `""`, meaning "not set". `notifyEmails` is a list, so "not set" is the empty list: it is only the default and cannot be written (the task says 1 to 5).
- Reason: staff must be able to clear a field, and the web then falls back to its `VITE_*` value. Keeping the row keeps the `updated_by` history.
- Files: packages/db/src/settings.ts, apps/web/src/lib/site-settings.ts

## Response shape of the settings APIs (T07)
- Options: `{ settings: {...} }`; a flat object.
- Chosen: a flat object: `{ inquiryEmail, whatsappNumber, messengerPage }` on the web, all seven keys in the admin. The admin `PUT` returns the same flat object.
- Reason: the task says "returns the public keys" and "returns all keys". The flat shape is the simplest to consume and every key keeps its name.
- Files: apps/web/api/routes/settings.ts, apps/admin/api/routes/settings.ts

## Can staff see the Settings page? (T07)
- Options: owner-only page; visible to everyone with a read-only form for staff.
- Chosen: the sidebar item and `GET /api/admin/settings` are open to every signed-in user. Staff see the fields disabled, with a note. Only `PUT` is owner-only (403 before the body is read). Owners also get a link to `/staff`.
- Reason: the task says to add Settings to the sidebar, and only the `PUT` is owner-only. Staff need the WhatsApp number and bank details to answer customers. The API enforces the rule; the disabled form is a courtesy.
- Files: apps/admin/src/pages/Settings.tsx, apps/admin/src/components/Layout.tsx, apps/admin/api/routes/settings.ts

## Where is the public subset filtered, and how are jsonb values read? (T07)
- Options: `GET /api/settings` calls `getPublicSettings()`, or it calls `toPublicSettings(await getSettings())`. For reading: Drizzle's jsonb mapping, or `value::text` plus `JSON.parse`.
- Chosen: the route calls the pure `toPublicSettings` on `getSettings()`, which picks exactly `PUBLIC_SETTING_KEYS`. `getSettings()` selects `value::text` and parses it itself.
- Reason: a route test can then stub only the database read and prove that private keys never get out. Drizzle's jsonb mapping calls `JSON.parse` on strings, which could turn the stored string "12345678" into a number and break `whatsappNumber`.
- Files: apps/web/api/routes/settings.ts, packages/db/src/settings.ts

## Test strategy for settings (T07)
- Options: one admin test file that mocks `@cirrus/db`; separate files; tests that write the real settings.
- Chosen: `settings.test.ts` (admin) stubs `getSettings` and `updateSettings` and uses a local router with a stub session guard. The real-session test (staff `PUT` gives 403, no write recorded) is in `settings.session.test.ts`, because a `vi.mock` is file-wide. The `packages/db` database tests snapshot the seven keys first and restore them in `afterEach` (raw `value::text`, `updated_at`, `updated_by`). No admin test writes a setting.
- Reason: real settings may already exist, and the admin and db test runs may overlap. `api/test/helpers.ts` has no `PUT`, so the session test builds its own request.
- Files: apps/admin/api/routes/settings.test.ts, apps/admin/api/routes/settings.session.test.ts, packages/db/src/settings.test.ts, apps/web/api/routes/settings.test.ts

## Is `notes` required in `POST /api/orders`, and what happens to unknown body keys? (T20)
- Options: reject a body with no `notes` (the `OrderRequest` type says it is required) or accept it; reject unknown keys or strip them.
- Chosen: a missing `notes` is accepted and stored as `""`. Unknown keys are stripped silently (zod's default). A client-sent `totalCents`, `unitPriceCents` or item `name` is therefore ignored.
- Reason: the lenient choice is reversible and cannot store anything the browser decided. Prices, names and the total always come from `getGearByIds`.
- Files: apps/web/server/routes/orders.ts, apps/web/server/routes/orders.test.ts

## Unknown or inactive item vs. price mismatch: which error comes first? (T20)
- Options: check the price first; check availability first.
- Chosen: availability first (`422 ITEM_UNAVAILABLE` with `fields["items.<index>"]`), then the total (`409 PRICE_CHANGED`).
- Reason: with an unknown or inactive item the server has no price to compare, so a total mismatch would be meaningless. The customer must remove the line before prices matter.
- Files: apps/web/server/routes/orders.ts

## Server log of a failing `createOrder` (T20)
- Options: catch the error in the route and log a redacted message; leave it to the router.
- Chosen: not caught. The response is the generic `500 INTERNAL_ERROR` (no error text, no contact details), tested with a failing mock. The router's `console.error` may still log Drizzle's "Failed query" message, which includes the query parameters (name, email, phone).
- Reason: logging belongs to the router, which T70 (hardening) owns. Changing it is outside T20's file list. Raise it in T70.
- Files: apps/web/server/routes/orders.ts, packages/server/src/router.ts

## Where do the hotel-date rules live, and how is "today" computed? (T20)
- Options: a `Date`-based check in UTC; compare YYYY-MM-DD strings using `Intl.DateTimeFormat` in `Asia/Ulaanbaatar`.
- Chosen: the schema checks the shape, then a round trip through a UTC `Date` (so `2030-02-31` fails), then `date >= today` as strings, where today is read from `new Date()` on each request in Asia/Ulaanbaatar. The tests fake only `Date` at 2030-01-01T17:00Z to prove the boundary.
- Reason: UTC would reject a valid "today" for several hours each day. Reading the clock per request keeps the check testable and avoids a stale module-level value.
- Files: apps/web/server/routes/orders.ts, apps/web/server/routes/orders.test.ts

## Database test for T20 creates its own gear rows (T20)
- Options: rely on seeded gear (`headlamp`, `tent`); insert test rows.
- Chosen: the test in `packages/db/src/orders.test.ts` inserts two `gear_items` rows with `test-t20-<a|b>-<uuid>` ids and deletes exactly those in a `finally`. The order is cleaned by the file's existing `afterEach`. I did not run it, because it needs a database URL and the orchestrator runs the db tests.
- Reason: it must not depend on whether the seed has run or on the real prices. `order_items.gear_id` has no foreign key, so deleting the gear rows first is safe.
- Files: packages/db/src/orders.test.ts

## Shape of the admin tour contract shared with T22 and T41 (T40)
- Options: put the admin DTO types in `types.ts` or in `admin-tours.ts`; name the itinerary array `days` (as in the task text) or something else; throw `HttpError` from `@cirrus/db` or a db-local error class.
- Chosen: the types, zod input schemas and `AdminTourError` (with `ADMIN_TOUR_ERROR_STATUS` code -> status) live in `packages/db/src/admin-tours.ts`, exported through `export *` in `index.ts`. The itinerary array is `itinerary` in both the response and the PUT body; `days` stays the integer column. The route maps `AdminTourError` to `HttpError` in `toHttpError` (apps/admin/server/routes/tours.ts). `registerTours` is the third `adminRoutes` entry; T22 appends `registerOrders` after it. Because `index.ts` re-exports with `export *`, T22's new `orders.ts` exports must not reuse any name exported by `admin-tours.ts`.
- Reason: `types.ts` is outside T40's file list, and `@cirrus/db` does not depend on `@cirrus/server`. A relation or key named `days` already caused the T10 collision bug. Fixing the registrar order up front avoids an edit conflict in the shared `routes/index.ts`.
- Files: packages/db/src/admin-tours.ts, packages/db/src/index.ts, apps/admin/server/routes/tours.ts, apps/admin/server/routes/index.ts

## What "a confirmed booking references the departure" means before bookings exist (T40)
- Options: block deleting any departure; check a bookings table (none exists yet); use `departures.seats_taken > 0`.
- Chosen: `DELETE /api/admin/departures/:id` is a single guarded `DELETE ... WHERE seats_taken = 0`. If no row is deleted, a re-read tells 404 `DEPARTURE_NOT_FOUND` apart from 409 `DEPARTURE_HAS_BOOKINGS`.
- Reason: `seats_taken` is the only booking signal in the schema; nothing references `departures` yet. Revisit when a bookings table lands (the check should then look at confirmed bookings, inside the same statement).
- Files: packages/db/src/admin-tours.ts

## Stale-write check without interactive transactions (T40)
- Options: read-compare-write in JS (racy); a guarded UPDATE followed by unconditional day statements; a locking guard statement that aborts the batch.
- Chosen: the first statement of the `updateTour` batch is `select 1 / (select count(*) from (select id from tours where id = $1 and date_trunc('milliseconds', updated_at) = $loaded for update) locked)`. A mismatch divides by zero, which rolls back the whole batch; a match takes the row lock, so a concurrent save waits, re-checks the row and fails. A failed batch is re-read to answer 404, 409 `STALE_TOUR` or 409 `SLUG_TAKEN`. Every tour write sets `updated_at` to `date_trunc('milliseconds', greatest(now(), updated_at + 1 ms))`, so it always changes and round-trips exactly through a JS Date. `reorderPhotos` uses the same divide-by-zero guard to abort when the photo count changed since it was read. The DB test with two `Promise.allSettled` saves passes (exactly one wins).
- Reason: Neon HTTP only offers `db.batch` (one transaction, no branching). A guarded UPDATE alone would not stop the day statements that follow it, and two saves in the same millisecond could share a new `updated_at`.
- Files: packages/db/src/admin-tours.ts, packages/db/src/admin-tours.test.ts

## Which writes bump the tour's `updatedAt`, and who may edit tours (T40)
- Options: only PUT bumps it; every write to the `tours` row bumps it; photo and departure writes bump it too. Owner-only or staff and owner.
- Chosen: PUT, publish, unpublish, archive, restore and duplicate bump `tours.updated_at` (each returns the full tour with the new value). Photo and departure endpoints do not touch the tour row, so they never make an open editor stale; a deleted photo only nulls `tour_days.photo_id` (FK), and a later PUT that still names it gets 422 on `itinerary.<i>.photoId`. Staff and owners may both use every tour route (only the `/api/admin` session guard applies). PUT on an archived tour is allowed. Publishing an archived tour is allowed (it passes the same checks).
- Reason: status changes are tour changes another editor should notice; photos and departures have their own endpoints and are not part of the PUT document. The task does not restrict tour editing to owners. All of these are reversible.
- Files: packages/db/src/admin-tours.ts, apps/admin/server/routes/tours.ts

## Photo delete closes the position gap; duplicate naming (T40)
- Options: leave a gap in photo positions after a delete; shift the later photos down. For the copy's slug: `<slug>-2` or a slug from "<name> copy".
- Chosen: `deletePhoto` deletes the row and moves the later photos down by one with the two-step +1000 shift, in one batch, so positions stay 0..n-1 and position 0 stays the cover. A duplicate is named "<nameEn> (copy)" (`nameMn` gets " (хуулбар)" when set) with a slug from `slugify("<nameEn> copy")` plus the usual `-2` suffix, keeps `sortOrder`, and copies photos and days with new ids (day `photoId` remapped to the copied photo) in one batch; departures are not copied.
- Reason: the list and the public DTO take position 0 as the cover, and later reorders assume dense positions.
- Files: packages/db/src/admin-tours.ts

## departureUpdateSchema no longer derives from departureCreateSchema (T40)
- Options: keep `departureCreateSchema.partial()` (contract step); write the update schema explicitly.
- Chosen: explicit optional keys without defaults. Same export name and same accepted keys.
- Reason: `.partial()` kept the notes' `default(null)`, so `PATCH {capacity: 9}` would have cleared `noteEn`, and an empty `{}` passed the "at least one key" refine. Caught by the route test.
- Files: packages/db/src/admin-tours.ts, apps/admin/server/routes/tours.test.ts

## Where booking target validation lives (T30)
- Options: check the tour and departure in the route (more db calls from web code); check them inside `createBooking` and map the error to 422 in the route.
- Chosen: `createBooking` resolves `tourSlug` (published only), checks the departure belongs to that tour and is upcoming (`start_date >= current_date`), and loads gear, then throws `BookingInputError` with a `fields` map. The route maps it to `422 BOOKING_INVALID`. A `departureId` without a `tourSlug` is rejected too.
- Reason: the tour name snapshot needs the tour row anyway, and the same function can then be reused safely by other callers.
- Files: packages/db/src/bookings.ts, apps/web/server/routes/bookings.ts

## Booking start dates in the past are rejected (T30)
- Options: accept any date; reject a `dateFrom` before today (Asia/Ulaanbaatar), as T20 does for hotel delivery.
- Chosen: reject a past `dateFrom`. `dateTo` only has to be a real date on or after `dateFrom`. The two date helpers are copied into the route because `orders.ts` routes are not in T30's file list.
- Reason: same rule as T20; a request for a trip that already started is almost surely a typo.
- Files: apps/web/server/routes/bookings.ts

## Text limits and optional fields for bookings (T30)
- Options: invent new limits; reuse T20's limits (name 1-120, email max 254, phone 5-40 with digits, spaces and + - ( ), notes max 2000).
- Chosen: T20's limits. The destination limit (1-200 characters) is my own choice, as the task names none. `children`, `interests`, `notes`, `gift`, `preferredChannel` and `gear` have defaults (0, [], '', false, 'email', []); `direction`, `adults`, `datesFlexible` and `contact` are required. Interests must come from `INTERESTS` with no duplicates. An empty phone string counts as no phone. Unknown keys are stripped.
- Reason: consistent with checkout, and the most conservative choice where the task is silent. Loosening later is easy; tightening would break clients.
- Files: apps/web/server/routes/bookings.ts

## No seat check and no status transition rules in T30 (T30)
- Options: check `capacity - seats_taken` on create and enforce a status workflow; leave both to T32.
- Chosen: `createBooking` does not look at seats, and `updateBooking` accepts any status (including leaving `cancelled`). It does not touch `departures.seats_taken`. `status_changed_at` and `status_changed_by` move only when the status really changes; setting the same status again leaves them alone.
- Reason: the task says seat logic goes in T32. The T40 guard on departure delete (`seats_taken = 0`) stays as it is.
- Files: packages/db/src/bookings.ts

## No retry on a booking code collision (T30)
- Options: retry the insert on a unique violation; do what `createOrder` does and rely on the code space.
- Chosen: no retry. `BK-` plus 8 characters from a 32-character alphabet (about 1.1e12 codes), copied from `orders.ts` because that file is not in T30's list.
- Reason: same trade-off as orders. A collision would surface as a 500 and the customer can resubmit.
- Files: packages/db/src/bookings.ts

## Where the checkout's error mapping lives (T21)
- Options: put the mapping inside `Checkout.tsx`; put it in a new pure module `src/checkout-errors.ts`.
- Chosen: new `apps/web/src/checkout-errors.ts` (`classifyOrderError`, `firstInvalidField`, `RETRY_MESSAGE`) with its own test.
- Reason: the lint rule `react-refresh/only-export-components` stops a component file exporting helpers, and vitest runs in node with no jsdom, so a component file can't be tested. The file is outside the ownership list in the task but touches nothing of T14's.
- Files: apps/web/src/checkout-errors.ts, apps/web/src/checkout-errors.test.ts

## `apiFetch` takes an `expectStatus` option (T21)
- Options: return `{ status, data }` from `apiFetch`; add an optional `expectStatus` that turns any other success status into `INVALID_RESPONSE`.
- Chosen: `expectStatus`. `apiFetch<T>` still returns just the parsed body, so T31 and T51 call it the simple way.
- Reason: the task says `placeOrder` returns the confirmation only on 201. Conservative and easy to change.
- Files: apps/web/src/api/client.ts, apps/web/src/api/orders.ts

## The checkout phone field becomes required (T21)
- Options: keep phone optional and let the server answer 422; make the input `required` and drop the "Optional" tag.
- Chosen: required.
- Reason: `POST /api/orders` rejects an empty `contact.phone` (5–40 characters), so an optional field would always fail for visitors who skip it. Reversible by relaxing the server schema (T20) and restoring the tag.
- Files: apps/web/src/Checkout.tsx

## No CSS change for the checkout error and notice (T21)
- Options: add dedicated styles to `index.css`; reuse the existing `.field-error` class.
- Chosen: reuse `.field-error` for field errors and for the `PRICE_CHANGED` / `ITEM_UNAVAILABLE` notice. Each input and its error sit in a plain `<div>` so the existing grid and label styles are unchanged.
- Reason: `index.css` is not in T21's ownership list.
- Files: apps/web/src/Checkout.tsx

## Known limits of the `PRICE_CHANGED` refresh (T21)
- Options: change `catalog.tsx` now; document the limits and leave it.
- Chosen: document only. `catalog.tsx` is not in T21's list.
- Reason: (1) `/api/catalog` is cached at the CDN (`s-maxage=300`), so `useCatalog().refresh()` can briefly return the old prices, and the visitor may see `PRICE_CHANGED` again on the next try. (2) A failed `refresh()` puts the whole catalog in its error shell, which unmounts the checkout and loses the typed form values. (3) If the refresh empties the cart, the empty-cart view shows the notice but the form values are lost.
- Files: apps/web/src/catalog.tsx (unchanged), apps/web/src/Checkout.tsx

## Unknown 4xx answers show the retry message (T21)
- Options: show the server's message for any unrecognised error; show the generic retry message.
- Chosen: the generic message "We couldn't place your order. Please check your connection and try again." for network errors, 5xx, unknown 4xx and non-`ApiError` failures.
- Reason: raw server text for an unknown code is not written for visitors. Easy to widen later.
- Files: apps/web/src/checkout-errors.ts, apps/web/src/Checkout.tsx

## An unknown tour slug on `GET /api/reviews` gives an empty list (T50)
- Options: 404 `TOUR_NOT_FOUND`; 200 with an empty list.
- Chosen: 200 with `{ reviews: [], nextCursor: null }`.
- Reason: one code path in the db layer, and a draft tour looks the same as a missing one, so no unpublished slug is confirmed. Easy to tighten later.
- Files: packages/db/src/reviews.ts, apps/web/server/routes/reviews.ts

## The review of an unpublished tour hides the tour name (T50)
- Options: show the tour name regardless of status; join only published tours and show no tour.
- Chosen: the join to `tours` keeps `status = 'published'` in its ON clause, so `tourSlug` and `tourName` are `null` for a review of a draft or archived tour. The review itself stays public (it was approved).
- Reason: a draft tour's slug and name must never leak through the reviews list.
- Files: packages/db/src/reviews.ts

## `limit` is not a public query parameter (T50)
- Options: accept `?limit=` clamped to 1..50; fixed page size of 10.
- Chosen: the route only takes `tour` and `cursor`; the page size is the db default of 10 (`listApprovedReviews` still clamps a `limit` to 1..50 for other callers).
- Reason: the task lists only `tour` and `cursor`, and a fixed size keeps CDN cache keys few. An unknown `limit` is ignored.
- Files: apps/web/server/routes/reviews.ts, packages/db/src/reviews.ts

## `country_code` is a format check, not an ISO list check (T50)
- Options: validate against the full ISO 3166-1 list; check `^[A-Z]{2}$` in the route and in a database check constraint.
- Chosen: the format check only. The route upper-cases and trims first.
- Reason: a list would need a dependency or a table to maintain; a wrong but well-formed code only affects a display flag. Reversible later.
- Files: packages/db/src/schema/reviews.ts, apps/web/server/routes/reviews.ts

## Spam protection for `POST /api/reviews` is left to T70 (T50)
- Options: add rate limiting or a honeypot now; leave it.
- Chosen: leave it. Reviews are `pending` and only staff approval makes them public, so spam cannot reach visitors.
- Reason: the task lists no anti-abuse scope, and the shared approach belongs in T70.
- Files: apps/web/server/routes/reviews.ts

## The real-DB catalog tests fail until the T50 migration is applied (T50)
- Also affected: the `catalog queries`, `admin tours (database)`, `catalog seed` and `reviews` tests in packages/db, which call `listPublishedTours` or `reviews` directly.
- Options: guard `listPublishedTours` against a missing `reviews` table; leave it and let the orchestrator migrate.
- Chosen: leave it. `GET /api/catalog` now reads `reviews` for the ratings aggregate, so against a database without the `reviews` table `apps/web/server/routes/catalog.size.test.ts` fails with a "relation does not exist" error. It passes once `db:migrate` has run.
- Reason: the task says the orchestrator migrates before every verify pass, and swallowing a missing-table error would hide real faults in production.
- Files: apps/web/server/routes/catalog.size.test.ts (unchanged), packages/db/src/catalog.ts

## What shared contract does session T42 write for the Codex track (T52)? (T42)
- Options: invent shared types or contract tests for T52; write no new code and state only the shared-file rules and existing conventions.
- Chosen: no new code. The T42 task file prescribes no SDL, types or contract tests, and the two tracks share no runtime code. T52 writes its own db functions, routes and `lib/reviews.ts`. The T42 track reads none of it. The only shared surface is `apps/admin/src/App.tsx` (T42 swaps the `tours/:id` element; T52 adds one import and one `reviews` route) and the `ConfirmDialog` that T52 reuses unchanged.
- Reason: types written outside the T42 ownership list would be unrequested files that T52 or a later task has to rewrite. Both tracks only touch different lines of `App.tsx`.
- Files: none (apps/admin/src/App.tsx is edited by both tracks, on different lines)

## How to get useBlocker in the admin SPA (T42)
- Options: keep `<BrowserRouter>` and only use `beforeunload` plus a hand-made click interceptor; switch `main.tsx` to a data router (`createBrowserRouter` + `RouterProvider`) with one `*` splat route that renders the whole app.
- Chosen: the data router. `AuthProvider`, `<App />` and `<Toaster />` are rendered by the single splat route, so the `<Routes>` in `App.tsx` are unchanged.
- Reason: in react-router v7 `useBlocker` throws outside a data router, and the task requires the router blocker. This is the smallest change that makes it work. To undo: restore `<BrowserRouter>` in `main.tsx` and delete the `useBlocker` call in `TourEditor.tsx`.
- Files: apps/admin/src/main.tsx (not on the T42 ownership list), apps/admin/src/pages/TourEditor.tsx

## What does the editor do with the shared `ConfirmDialog` and its hard-coded "Deleting…"? (T42)
- Options: edit `ConfirmDialog` (T41's file, not on the T42 list); write a second confirm component; reuse it as is where "Deleting…" is true.
- Chosen: reuse it unchanged for "Remove day" (always `busy={false}`, so the label never shows) and "Delete departure" (where "Deleting…" is correct). The stale-save dialog (Reload only, no Cancel) and the unsaved-changes dialog (Stay / Leave) are small own components in `components/tour-editor/`.
- Reason: no change to a file outside the T42 list, and the two dialogs have different buttons than `ConfirmDialog`.
- Files: apps/admin/src/components/tour-editor/StaleDialog.tsx, UnsavedDialog.tsx, ItinerarySection.tsx, DeparturesSection.tsx

## What does "Itinerary · N days" count, and how does it relate to the Days field? (T42)
- Options: N = the Days column; N = the number of day cards; sync the two automatically.
- Chosen: N = the number of day cards. The Days number input stays its own value (the `days` column). When they differ, a hint under Days says how many days the itinerary has. Nothing is synced.
- Reason: the server stores both independently and a tour may legitimately list fewer day cards than days; auto-syncing would silently change data.
- Files: apps/admin/src/components/tour-editor/BasicsSection.tsx, ItinerarySection.tsx

## Are departures part of the editor's unsaved-changes state? (T42)
- Options: include them in the draft and the tour `PUT`; keep them separate and save each row through the departure endpoints.
- Chosen: separate. Add, edit and delete call `POST /tours/:id/departures`, `PATCH` and `DELETE /departures/:id` immediately. They are not in the dirty state, and the section says so under its heading.
- Reason: the task says so ("These call the departure endpoints directly, not the tour PUT"), and departure writes do not change the tour's `updatedAt`, so they cannot cause a stale save.
- Files: apps/admin/src/components/tour-editor/DeparturesSection.tsx

## Where do the preview's "EN 92% · MN 40%" numbers come from? (T42)
- Options: the server's `completeness` from the last load or save; compute the same rule in the browser on the draft.
- Chosen: compute it in the browser from the draft (`draftCompleteness`, the same rule as the server's rule 11: name, type, timing, introduction, and each day's title and description), so the preview updates while typing. After a save the draft equals the server's data, so both agree.
- Reason: a "live" preview that only changes on save would not be live. The rule is repeated in one small function with a unit test; if the server rule changes, that function has to change with it.
- Files: apps/admin/src/lib/tour-editor.ts (`draftCompleteness`), apps/admin/src/components/tour-editor/PreviewPanel.tsx

## What happens with an inclusion that has no English text when saving? (T42)
- Options: drop empty inclusion rows silently before sending; send them and show the server's "Required" error on the row.
- Chosen: send them and show the error inline on that row (the 422 names `inclusions.N.textEn`).
- Reason: dropping rows would shift the indexes that the server's field errors refer to, and silently deleting what the user added is worse than a clear message. The user can remove the row.
- Files: apps/admin/src/components/tour-editor/InclusionsSection.tsx, apps/admin/src/lib/tour-editor.ts

## Does the editor change the slug? (T42)
- Options: add a slug input; send the loaded slug unchanged.
- Chosen: send the loaded slug unchanged. The `PUT` body requires a slug, but the task's scope lists no slug field.
- Reason: changing URLs is a separate decision (the server locks the slug after the first publish), and the conservative choice is to keep what is stored.
- Files: apps/admin/src/lib/tour-editor.ts (`draftToPayload`)

## What does `updateBooking` do when the status patch equals the current status? (T32)
- Options: throw `INVALID_TRANSITION`; treat it as a no-op.
- Chosen: a no-op. No error, no seat change, and `status_changed_at/by` stay as they are. `BOOKING_TRANSITIONS` therefore never lists a status as a move to itself.
- Reason: the existing test already expects a same-status patch to leave the trail alone, and a double-click or a stale tab must not count seats twice or show an error.
- Files: packages/db/src/bookings.ts, packages/db/src/bookings.test.ts

## Where does the booking transition table live? (T32)
- Options: in `@cirrus/db/types` (import-free, usable by the SPA); in `bookings.ts` and mirror it in the admin SPA.
- Chosen: `BOOKING_TRANSITIONS` and `BookingTransitionError` in `packages/db/src/bookings.ts`. The SPA mirrors the table in `apps/admin/src/lib/bookings.ts`.
- Reason: the plan approved for T32 does this, and `types.ts` is owned by the T30/T31 request types. The test file pins the exact table, so a drift in the DB copy is caught; the SPA copy is covered by its own test.
- Files: packages/db/src/bookings.ts, apps/admin/src/lib/bookings.ts

## How does `updateBooking` detect a full departure? (T32)
- Options: the `departures_seats_taken_check` CHECK violation rolls the batch back; a guarded UPDATE (`seats_taken + n <= capacity`) followed by a count check.
- Chosen: the CHECK constraint. The seat UPDATE and the booking UPDATE run in one `db.batch`. If the error chain names `departures_seats_taken_check` while entering `confirmed`, it throws `DEPARTURE_FULL` (409) and the status stays unchanged.
- Reason: the constraint already exists, so no schema change is needed, and Neon HTTP has no interactive transactions. The seat UPDATE locks the booking row with `EXISTS (... FOR UPDATE)` and re-checks its status, so a concurrent change makes both statements match nothing. The booking UPDATE returns no row in that case and the caller gets `INVALID_TRANSITION`.
- Files: packages/db/src/bookings.ts, packages/db/src/bookings.test.ts

## Does leaving `confirmed` fail when `seats_taken` has drifted below the party size? (T32)
- Options: plain `seats_taken - n` (the CHECK would block the cancel); `greatest(seats_taken - n, 0)`.
- Chosen: `greatest(..., 0)`.
- Reason: a drifted counter (for example after a manual fix) must never stop staff from cancelling a booking. The cost is that a drift stays hidden; entering `confirmed` is still guarded by the CHECK.
- Files: packages/db/src/bookings.ts

## What does a custom booking with no tour show as its title, and how is a same-status patch with notes handled? (T32)
- Options: "Custom trip" only; "Custom: <interests>", then the start of the message, then "Custom trip". For the patch: send the status along, or leave it out of the UPDATE.
- Chosen: "Custom: <interests joined by commas>", else "Custom: <first 60 characters of the message>", else "Custom trip". When the status equals the current one, the UPDATE writes the notes only.
- Reason: the mock-up could not be read (bundled template), and the task text only says "Custom: …". Leaving the status out of a same-status UPDATE means a change that lands between the read and the write cannot be overwritten without its seat accounting.
- Files: apps/admin/src/lib/bookings.ts, packages/db/src/bookings.ts

## Does the T43 session need a new shared contract (SDL, types, contract tests) for the Codex track? (T43)
- Options: write new shared types and contract tests anyway; write nothing and point Codex at the contract that already exists.
- Chosen: write nothing. The Claude task file (T43) prescribes no shared contract, and the Codex track (T51) uses only the T50 review API, which is already typed in `packages/db/src/types.ts` (`ReviewRequest`, `PublicReviewDTO`, `ReviewListDTO`, `ReviewConfirmation`, `TourRatingDTO`, `TourDTO.rating`) and tested in `apps/web/server/routes/reviews.test.ts`. The two tracks touch disjoint files (admin photo uploads vs web reviews UI).
- Reason: new types or tests outside the task text would add files nobody asked for, and a second copy of the review types could drift from the one the API uses.
- Files: none

## What alt text does a new upload get, given that the API requires non-empty alt text? (T43)
- Options: allow an empty `altEn` on create (needs a `packages/db` change to `photoCreateSchema` and a NOT NULL column); send a placeholder derived from the file name and let staff edit it right after.
- Chosen: a placeholder from the file name (`gobi_dunes-at-dawn.JPG` -> "Gobi dunes at dawn", or "Tour photo"). The new tile shows the field so staff can fix it.
- Reason: `photoCreateSchema` and the `alt_en` column are outside T43's ownership. Consequence: the "EN alt required for publishing" check will not fire for a new upload, because the placeholder is non-empty. If the client wants that check to bite, a human should allow an empty alt on create in `packages/db`.
- Files: apps/admin/src/lib/upload-photo.ts

## When is a photo's blob deleted along with its row? (T43)
- Options: always delete the blob; delete it only when it is a Vercel Blob URL under `tours/` or `gear/` and no `tour_photos` or `gear_items.photo_url` row still uses it.
- Chosen: the second. The row is deleted first, then the blob. A failed `del()` is logged without the token and the response is still 200 `{url, blobDeleted:false}`.
- Reason: `duplicateTour` copies photo URLs, so deleting a shared blob would break the copy. Seeded photos on other hosts must never be deleted. A leftover file is harmless; a row pointing at a deleted file is not.
- Files: apps/admin/server/routes/uploads.ts, apps/admin/server/lib/upload-target.ts

## How does the browser clean up a blob when the database insert fails after a successful upload? (T43)
- Options: give the browser delete rights through the token route; add an admin route the browser calls.
- Chosen: `POST /api/admin/uploads/discard` with `{url}`. It only deletes Vercel Blob URLs under `tours/` or `gear/` that no row uses (422 `INVALID_BLOB_URL`, 409 `BLOB_IN_USE` otherwise). The client calls it best effort and rethrows the insert error.
- Reason: a client token from `handleUpload` can only upload. The route is behind the session guard and refuses anything that could be a live photo.
- Files: apps/admin/server/routes/uploads.ts, apps/admin/src/lib/upload-photo.ts

## Where does `DELETE /api/admin/photos/:id` live now? (T43)
- Options: keep it in `tours.ts` and call `del()` from there; move it to `uploads.ts` and register `registerUploads` before `registerTours`.
- Chosen: moved to `uploads.ts`. The route and its tests were removed from `tours.ts` and `tours.test.ts` (T40-owned, small edit), and the malformed-id and delete tests now live in `uploads.test.ts`.
- Reason: the router uses the first matching route, and the delete now has to call `del()`. Two registrations of the same route would leave one of them dead.
- Files: apps/admin/server/routes/uploads.ts, apps/admin/server/routes/tours.ts, apps/admin/server/routes/tours.test.ts, apps/admin/server/routes/index.ts

## Does the editor's drag-to-reorder or alt text edit go through the unsaved-draft state? (T43)
- Options: add photos to the draft saved by the Save button; save each photo change straight to the API like departures do.
- Chosen: straight to the API. After a removal the page also clears the removed photo from the itinerary days (draft, saved copy and loaded tour alike), because the server already set those days' photo to null.
- Reason: the photo endpoints are separate from `PUT /tours/:id`, and an upload cannot wait for Save. Clearing the day references keeps the dirty flag unchanged and stops the next Save from sending a photo id that no longer exists.
- Files: apps/admin/src/components/tour-editor/PhotosSection.tsx, apps/admin/src/pages/TourEditor.tsx

## What happens to the staff order email when `notifyEmails` is empty? (T23)
- Options: throw and log a failure; skip the staff email silently; send it to `inquiryEmail`.
- Chosen: skip it. Only the customer email is sent, so a local run logs one `[email:dev]` line instead of two until `notifyEmails` is set in Settings.
- Reason: an unset setting is not an error, and falling back to another address could send order details somewhere nobody chose. Reversible by setting `notifyEmails`.
- Files: apps/web/server/emails/order.ts, apps/web/server/routes/orders.ts

## What does the customer email say when `bankTransferDetails` is empty? (T23)
- Options: send a bank-transfer order with no payment instructions; say the details will follow by email.
- Chosen: "We'll email you the bank transfer details shortly", still naming the order code as the payment reference.
- Reason: the order is already stored, and a blank block would look broken. Staff can still follow up.
- Files: apps/web/server/emails/order.ts

## What does the staff order email do when `adminUrl` is empty? (T23)
- Options: link to a relative path; omit the link.
- Chosen: omit the link. The order code is still shown in the subject and body.
- Reason: a relative or guessed URL would be a dead link in an email client.
- Files: apps/web/server/emails/order.ts

## Which parts of `emails/order.ts` are shared with the booking emails (T33)? (T23)
- Options: duplicate the helpers in `booking.ts`; export them from `order.ts`.
- Chosen: export `formatUsd`, `multilineHtml`, `adminLink`, `paragraphHtml`, `labelledHtml`, `EMAIL_FOOTER`, `OutgoingEmail` and `sendAfterResponse(kind, code, emails)`. The T33 track imports them and does not edit `order.ts`.
- Reason: one place for escaping, the admin link rule and the `<kind> email failed code=…` log line, so the two tracks cannot drift.
- Files: apps/web/server/emails/order.ts

## How does a new gear item get its photo when `photo_url` is NOT NULL and uploads need an existing row? (T44)
- Options: make `photo_url` nullable (schema change); upload under a temporary prefix and move it; create the item inactive with an empty photo and let the editor add the photo afterwards.
- Chosen: `POST /api/admin/gear` stores `photoUrl=''` and `active=false`. The editor uploads to `gear/<id>/` once the row exists, and the upload is saved with `PUT`. Activating an item with no photo (or removing the photo of an active item) is 422 `PHOTO_REQUIRED`. `listActiveGear` only returns active items, so the empty string never reaches `/api/catalog`.
- Reason: no schema change or migration, and no change to `uploads.ts`/`upload-target.ts`, which already check that the `gear/<id>` row exists.
- Files: packages/db/src/admin-gear.ts, apps/admin/src/components/gear/GearPhotoField.tsx

## What is a valid gear id? (T44)
- Options: only `^[a-z0-9-]{2,40}$` as the task says; add rules.
- Chosen: that pattern plus no leading or trailing hyphen, and the id `order` is reserved.
- Reason: `PUT /api/admin/gear/order` is a fixed route and `order` as an id would be ambiguous. A leading hyphen is not allowed by the existing upload path pattern. Existing seeded ids all satisfy the stricter rule.
- Files: packages/db/src/admin-gear.ts, apps/admin/src/components/gear/gear-model.ts

## Who deletes the old blob when a gear photo is replaced, and does a PATCH or a reorder bump `updated_at`? (T44)
- Options: delete in a new server route; delete in `PUT`; the client calls the existing `/api/admin/uploads/discard`. For `updated_at`: bump on every write; bump only on edits.
- Chosen: the client calls `/uploads/discard` for the old blob after a successful save, and for the new blob if the save fails (best effort). `PATCH { active }` bumps `updated_at`; `PUT /order` does not.
- Reason: the discard route only deletes blobs no row uses, so seeded photos are never touched, and no server change is needed. Toggling Active changes what customers see, so an open editor should be told it is stale. Moving a row is not an edit, and a reorder must not make every open editor stale.
- Files: apps/admin/src/components/gear/gear-api.ts, packages/db/src/admin-gear.ts

## How does the price box read a comma? (T44)
- Options: strip every comma; accept a comma as a decimal separator; accept commas only as thousands separators.
- Chosen: `1,200` and `$1,200.50` are accepted. `18,5` and `1,20` are rejected with the usual price message.
- Reason: stripping every comma turned `18,5` into 185 dollars, a 10x price error. A decimal comma is not guessed at.
- Files: apps/admin/src/components/gear/gear-model.ts

## Does the rate limiter count a request before or after the body is validated? (T70)
- Options: count only requests that pass validation; count every POST before reading the body.
- Chosen: `await limit(context)` is the first statement of each POST handler, so every POST counts, valid or not.
- Reason: a bot sending junk would otherwise never reach the limit, and counting after validation would need the database for requests that are rejected anyway. The cost: a customer who fixes validation errors several times can hit 5 per 10 minutes. The limits in the task are generous enough for that, and a 429 carries `Retry-After`.
- Files: packages/server/src/rate-limit.ts, apps/web/server/routes/orders.ts, bookings.ts, reviews.ts

## What happens when the rate-limit table cannot be reached? (T70)
- Options: fail closed (503/429); fail open (let the request through).
- Chosen: fail open. The limiter logs the error name and the bucket, never the client address or the key, and lets the request continue.
- Reason: the routes need the database anyway, so a real outage still fails at `createOrder`, while a limiter-only fault (for example the table is not migrated yet) must not take checkout down.
- Files: packages/server/src/rate-limit.ts

## Which bucket do requests without `x-forwarded-for` share? (T70)
- Options: skip the limit; one shared `unknown` bucket; fall back to another header.
- Chosen: one shared `unknown` bucket per route (the key is still sha256 of bucket + 'unknown' + salt).
- Reason: the conservative choice. Vercel always sets `x-forwarded-for`, so in production this only affects odd local traffic, and a bot that strips the header cannot escape the limit.
- Files: packages/server/src/rate-limit.ts

## What if `RATE_LIMIT_SALT` is not set? (T70)
- Options: throw; refuse the request; hash with an empty salt and warn once.
- Chosen: hash with an empty salt and log one warning without any value.
- Reason: a forgotten Vercel variable must not break checkout. The cost is that keys are then a plain sha256 of bucket + IP, which is guessable for a known address. The human adds the variable after the deploy (listed in the handoff and in context.md).
- Files: packages/server/src/rate-limit.ts, docs/planning/context.md

## Where is the honeypot checked, and what does a bot get back? (T70)
- Options: before reading the body; after validation.
- Chosen: after `readJson`. A body with a filled `website` and valid fields gets the normal 201 with a made-up reference (`CT-` or `BK-` plus 8 characters from the real alphabet; reviews return `{ status: 'pending' }`). A body that is also invalid still gets the normal 422. Nothing is looked up, stored or emailed on the honeypot path. The field is removed from the parsed body, so it never reaches `createOrder`, `createBooking` or `createReview`.
- Reason: reusing the existing validation keeps the route code short, and the 422 for broken bodies is the same answer any client would get. The honeypot request still counts against the rate limit.
- Files: apps/web/server/routes/orders.ts, bookings.ts, reviews.ts

## How do the forms send `website` when the shared request types have no such key? (T70)
- Options: add `website?` to `OrderRequest`, `BookingRequest` and `ReviewRequest` in `packages/db/src/types.ts`; type it locally in the forms.
- Chosen: each form builds `X & { website?: string }` and passes that variable to the existing `placeOrder`, `createBooking` and `createReview`.
- Reason: `packages/db/src/types.ts` and `apps/web/src/api/*.ts` are not in this session's allowlist. A variable with an extra property is assignable to the narrower parameter type, and `apiFetch` serialises the whole object.
- Files: apps/web/src/Checkout.tsx, apps/web/src/Planner.tsx, apps/web/src/components/reviews/ReviewDialog.tsx

## Does `@cirrus/server` depend on `@cirrus/db`? (T70)
- Options: the limiter takes the counter as an injected function (no dependency); `@cirrus/server` imports `@cirrus/db` directly.
- Chosen: direct dependency (`"@cirrus/db": "*"`, same form as `apps/web`). `@cirrus/db` does not import `@cirrus/server`, so there is no cycle.
- Reason: the task says the limiter is "backed by `@cirrus/db`" and a route then needs only `rateLimit({ bucket, limit, windowSeconds })`. `yarn.lock` did not change, because yarn 1 does not list workspace packages in it.
- Files: packages/server/package.json, packages/server/src/rate-limit.ts

## How does the e2e suite start the two dev servers? (T71)
- Options: two `webServer` entries (one `yarn workspace` per app); one `yarn dev` entry plus a wait for the admin port.
- Chosen: one `webServer` running `yarn dev` from the repo root, waiting for the web port (5173), with `reuseExistingServer: true`. `e2e/global-setup.ts` polls the admin port (5174) until it answers.
- Reason: `yarn dev` is the documented way to run both apps and also starts the `tsc --watch` of the packages they import. A `webServer` only waits for one URL.
- Files: e2e/playwright.config.ts, e2e/global-setup.ts

## How does a second run avoid the review rate limit (3 per hour per IP)? (T70, T71)
- Options: delete `rate_limits` rows between runs; use a fresh client address per run.
- Chosen: each run picks one random address in 203.0.113.0/24 (TEST-NET-3), sent as `x-forwarded-for` on the browser's calls to the web API (a context route) and on the direct API calls. The suite never touches `rate_limits`.
- Reason: the cleanup script then stays limited to `e2e+` and `E2E` rows, as the task requires, and the production limiter is not changed. The header is not set through `extraHTTPHeaders`, so it is not sent to other origins (fonts, images). The limiter keys on the first `x-forwarded-for` entry, and the dev plugin passes all headers on. If the dev plugin or a proxy ever replaced the header, the third run in an hour could get 429.
- Files: e2e/env.ts, e2e/helpers.ts

## How does the suite sign in to the admin app? (T71)
- Options: sign in in every admin spec; sign in once in a `setup` project and reuse the saved session.
- Chosen: a `setup` project signs in once and saves `e2e/.auth/admin.json` (ignored by git); the admin specs load it as `storageState`.
- Reason: one sign-in per run keeps Better Auth's own sign-in rate limit out of the way. The credentials come from `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`, and a missing variable fails with the variable names only.
- Files: e2e/tests/auth.setup.ts

## Does the admin bookings spec depend on the planner spec? (T71)
- Options: reuse the booking the planner spec made; create its own booking.
- Chosen: it creates its own booking with `POST /api/bookings` (flexible dates, first published tour, `e2e+` email).
- Reason: specs stay independent, and flexible dates cannot go stale. The planner form itself is covered by the planner spec.
- Files: e2e/tests/admin-bookings.spec.ts

## What does the cleanup script do, and when does it run? (T71)
- Options: cleanup only in global teardown; also at start. Delete reviews by name only; by name or `e2e+` email.
- Chosen: `e2e:cleanup` runs in both global setup and global teardown. It deletes orders and bookings with `contact_email LIKE 'e2e+%@example.com'` (order items cascade) and reviews with `name LIKE 'E2E %'` or an `e2e+` email. It then counts again and exits 1 if any match remains. `--check` runs only the host guard. The guard refuses unless the host in `DATABASE_URL` is listed in `E2E_DB_HOST_ALLOW`, and it never prints the URL or a driver error.
- Reason: running it at the start (before any spec writes) fails fast on a database nobody allowed and also clears rows an aborted run left. The review form takes an optional email, and the suite fills it, so matching it too catches a review whose name was edited. The re-count enforces "no `e2e+` rows left".
- Files: packages/db/scripts/e2e-cleanup.ts, packages/db/package.json, e2e/global-setup.ts, e2e/global-teardown.ts

## Where does the e2e workspace keep its ignore rules, and does it run in the root scripts? (T71)
- Options: edit the root `.gitignore`; use `e2e/.gitignore`. Give the workspace a `test` script; give it only `check-types`.
- Chosen: `e2e/.gitignore` (test-results, playwright-report, .auth) and a `check-types` script only. Root `yarn e2e` runs `playwright test`.
- Reason: the root `.gitignore` is not in this task's allowlist. With no `test`, `build` or `lint` script, root `yarn test`, `build` and `lint` skip the workspace, so they never start a browser. `check-types` type-checks the specs and needs no server. `turbo.json` is unchanged.
- Files: e2e/.gitignore, e2e/package.json, package.json

## The guard checks one database but the dev servers use their own env files (T71)
- Options: make the script read `apps/*/.env.local` too; document that the files must point at the same database.
- Chosen: document it in `e2e/README.md`.
- Reason: reading the apps' env files is off limits for agents, and the cleanup only knows `packages/db/.env`. If the apps pointed at a different database, the specs would write there and the cleanup would not find the rows. The human sets all three files to the same database before the first run and checks the counts after it.
- Files: e2e/README.md

## How does the runbook say to reset a staff password, when no reset route or email exists? (T72)
- Options: add a reset route or script (code change, outside this task); tell the owner to use SQL; document `create-owner --reset-password` followed by demoting the person on the Staff page.
- Chosen: document `create-owner --reset-password`, then set the role back to Staff immediately, and hand over the password only after that. The runbook warns that this briefly makes the person an owner and re-enables a disabled account.
- Reason: the task is documentation only. `PATCH /api/admin/staff/:id` changes only `role` and `disabled`, and `create-owner` is the only existing path that sets a password. Raw SQL on password hashes is more error-prone. A reset-by-email flow replaces this later.
- Files: docs/runbook.md

## How does the runbook describe Vercel, Neon and Resend settings that the repo cannot show? (T72)
- Options: state them as facts; leave them out; write them as steps for the owner and mark them "confirm in the dashboard".
- Chosen: steps for the owner, with "confirm in the dashboard" on the Vercel root directories, Ignored Build Step (`npx turbo-ignore`), Instant Rollback availability, Neon restore window, the Neon integration updating `DATABASE_URL` after a password reset, and the Resend domain status.
- Reason: nothing in the repo sets or proves these. Only `vercel.json` in each app folder and `turbo.json` are visible. Wrong facts in a runbook are worse than a marked gap.
- Files: docs/runbook.md

## What does T72 leave unchanged outside its two named context.md sections, and the `.env.example` files? (T72)
- Options: also fix the stale lines in context.md "Product" and "Infrastructure" and add `RATE_LIMIT_SALT`, `RESEND_API_KEY`, `EMAIL_FROM` to the `.env.example` files; change only "Repo layout" and "Environment variables".
- Chosen: change only the two named sections. The `.env.example` files and the stale lines stay as they are.
- Reason: the task's ownership list names `readme.md`, `docs/runbook.md` and those two sections only, and says no code changes. Left stale: "Product" still calls the admin "a scaffold" with placeholder pages, and "Infrastructure" says `/api/admin/*` stays closed until T05. The readme and runbook list the optional variables instead of the examples doing it.
- Files: docs/planning/context.md, readme.md, docs/runbook.md

## Which bookings block deleting a departure? (follow-up to T40, 2026-12-27)
- Options: only confirmed bookings (the T40 task text); every booking that is not cancelled; every booking.
- Chosen: every booking that is not cancelled (`new`, `contacted`, `confirmed`), plus the old `seats_taken = 0` check. Still 409 `DEPARTURE_HAS_BOOKINGS`.
- Reason: `bookings.departure_id` is ON DELETE SET NULL, so deleting would silently drop the requested departure from an open request, and confirming it later would count no seats. Staff can cancel the request first. The departure row is locked before the delete, so a booking arriving at the same moment is seen.
- Files: packages/db/src/admin-tours.ts, packages/db/src/admin-tours.test.ts, apps/admin/src/components/tour-editor/DeparturesSection.tsx

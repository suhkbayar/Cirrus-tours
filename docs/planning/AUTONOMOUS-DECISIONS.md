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

STATUS: DONE

# T50 verify: reviews schema and public API (Claude track), with T41 (Codex track) checked

Verifier: not the author. No source files were changed. The only writes are this file. The decisions file was not edited either (nothing new was undecided).

## Commands I ran (from the repo root)
| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0, "Already up-to-date" |
| `yarn workspace @cirrus/db test` | exit 0, 7 files, 174/174 pass, none skipped, so the `reviews` DB tests ran against the migrated database |
| `yarn build` | exit 0, 5/5 tasks |
| `yarn check-types` | exit 0, 7/7 tasks |
| `yarn lint` | exit 0, 2/2 tasks (admin, web) |
| `yarn test` | **1st run exit 1, 2nd run exit 0** (see "Flaky admin tests") |

On the passing `yarn test` run: db 174, server 45, email 20, web 214 (16 files), admin 117 passed and 5 skipped. The web `catalog.size` real-DB test passes now that the migration is applied.

### Flaky admin tests (not caused by T50)
- Run 1 of `yarn test`: `apps/admin/scripts/create-owner.test.ts` hit the 30 s timeout. It ran in parallel with the db suite on the same database.
- `yarn workspace @cirrus/admin test` alone: `server/routes/settings.session.test.ts` failed with `Failed query: select ... from "user"` through `NeonHttpPreparedQuery`. That is a different test, and it is a Neon HTTP error.
- Run 2 of root `yarn test`: all admin tests pass.
- Neither test touches reviews, and nothing in T50 changed `apps/admin/server` or `scripts`. This looks like Neon latency or network flakiness, but the orchestrator should know that the admin DB tests can fail intermittently. If the gate fails on those two files, re-run before treating it as a T50 problem.

## Rubric
1. **Acceptance criteria** (met)
   - Migration applies cleanly. `0005_T50_reviews.sql` creates the enum, the table, 5 CHECKs, the FK `ON DELETE set null` and the index `(tour_id, status, created_at DESC)`. The journal has idx 5. The DB tests pass against the migrated database, including the check-constraint test.
   - No public response carries `email`, `status` or a non-approved review:
     - `listApprovedReviews` names its columns one by one and filters on `status = 'approved'`.
     - The route copies each review through the `publicReview` whitelist.
     - The DB test asserts the exact 9 keys and that the JSON has no `@`.
     - The route tests feed `email` and `status` into the mock and show they are stripped.
   - Root build, check-types, lint and test pass (see the flake above).
2. **Contract**
   - `TourDTO.rating: TourRatingDTO | null` is required and `toTourDTO(row, rating = null)` fills it. `catalog-dto.test.ts` needed no change.
   - Review DTOs are in `packages/db/src/types.ts`.
   - Types check across all 7 packages.
3. **Standards**
   - Ratings come from one aggregate. `listPublishedTours` is `Promise.all([findTours(), getTourRatings()])`, and `getPublishedTourBySlug` makes one more aggregate call for its single tour, so it is not one query per tour.
   - API code is under `server/`, and nothing under `apps/admin` was changed by T50.
   - The route mirrors `bookings.ts` (zod, Ulaanbaatar clock, 201 with `no-store`) and reuses `CATALOG_CACHE_CONTROL`. Relative imports use `.js`.
   - The relation-name rule from T10 holds: there are no relations on `reviews`.
   - DB tests use unique values and delete only the recorded ids: reviews in `afterEach`, the three test tours in `afterAll`.
4. **Commands**: all pass (see above).
5. **Diff review**
   - `createReview` returns the whole row including `email`, but the route discards it and answers `{status:'pending'}`.
   - The rating maths `floor((sum*20 + count) / (2*count)) / 10` is correct half-up (checked 17/4 → 4.3, 449/100 → 4.5).
   - The tour-not-published check lives in the db layer and surfaces as 422 `REVIEW_INVALID` with `fields.tourSlug`.
   - The cursor uses the `created_at::text` timestamp, so microseconds are kept.
   - `GET /api/reviews` is cached 5 min at the CDN, so a newly approved review can take that long to appear. That matches "cached like the catalog".
6. **Graph reconcile**: **not done**, see below.

## T41 (Codex track), checked against its allowlist
- Files are `pages/Tours.tsx`, `components/ConfirmDialog.tsx`, `components/NewTourDialog.tsx`, `lib/tours.ts`, `lib/tours.test.ts`, and the `tours` route in `App.tsx`. All are within the allowlist.
- `App.tsx` also adds `tours/:id` as a `Placeholder "Tour editor"`, so "navigate to `/tours/:id`" does not land on a 404. This is a small extra, but it is in an allowlisted file.
- Wiring is present for duplicate (toast "Tour duplicated" with an "Open" action), archive with a toast **Undo** calling `restoreTour`, the "Create your first tour" empty state, and navigation to `/tours/<id>` after create.
- I did not run the admin UI, so "every action works against the database" is read from the code and the T40 API tests, not exercised end to end.

## Findings (all minor, non-blocking)
1. **Stale decision entry.** The last entry in `AUTONOMOUS-DECISIONS.md` ("The real-DB catalog tests fail until the T50 migration is applied") no longer holds now that the migration is applied. It is harmless history.
2. **Unfiltered-list test.** In `reviews.test.ts` the "hides an unpublished tour" check finds its row in `listApprovedReviews({ limit: 50 })`. It would start to miss the row once more than 50 approved reviews exist in the database.
3. **Cursor tie-break.** The pagination test uses distinct `created_at` values, so the `created_at = ... and id <` tie-break is never exercised.
4. **Test tours briefly public.** The DB tests insert `published` tours for a moment. This is the same pattern as earlier tasks on the pre-launch database.
5. **No approve or hide function yet.** Nothing moderates reviews, so no review can become public until a later task adds it. This is expected, as T50 is the public side only.
6. **Formatting nit in the shared `catalog.ts`.** `const toPhotoDTO =(photo ...` lost its space. It is in an earlier task's diff, not T50's.

## Not run (orchestrator-only)
`db:generate`, `db:migrate`, `db:seed --expect-noop` and drizzle-kit. I did not check that `db:generate` reports "No schema changes" for the current schema. I only compared `schema/reviews.ts` with the SQL by eye, and they match.

## Graph reconcile: pending (BLOCKED for this step only)
The `mcp__phi-memory__search_nodes` and `add_observations` tools are not on the allow list for unattended runs, so no entity was changed. I also left `confidence.jsonl` alone so the sidecar does not drift from the graph. Nothing was created, so no duplicates are possible.

Suggested observations for the next attended session. Rows 99 and 100 of `confidence.jsonl` (`conf V`) need their `on` date and `src` updated in the same step.

**`Decision: Cirrus db schema modules and DB test harness`**
- 2026-12-01 T50 verify (DONE): `schema/reviews.ts` adds enum `review_status` and table `reviews` with 5 CHECKs (rating 1–5, name 1–80, text 20–2000, country `^[A-Z]{2}$`, trip_month `YYYY-MM`), FK `tour_id` set null, and the index `(tour_id, status, created_at desc)`. Migration `0005_T50_reviews.sql` matches.
- `reviews.ts` (db): `createReview` (published tour or `ReviewInputError`, status pending), `listApprovedReviews` (keyset cursor, explicit columns, left join to `tours` ON `status = 'published'`), `getTourRatings` (one aggregate), `ratingFromTotals` (integer half-up).
- `TourDTO.rating` is `{average, count} | null`; `catalog.ts` imports `reviews.ts`, never the reverse.
- Verify run: db 174/174, root build, check-types and lint pass, and root test passes on the second run (the admin Neon tests are flaky).

**`Decision: Cirrus API routes use @cirrus/server toolkit`**
- 2026-12-01 T50: `apps/web/server/routes/reviews.ts`. `POST /api/reviews` returns 201 `{status:'pending'}` with `no-store`, never echoes the email, and maps `ReviewInputError` to 422 `REVIEW_INVALID`. `GET /api/reviews?tour&cursor` rejects a bad cursor with 422, returns 200 with an empty list for an unknown or draft slug, has no public `limit`, uses a field whitelist, and reuses `CATALOG_CACHE_CONTROL`. 36 route tests. Spam protection is left to T70.

## Ask first
Nothing new. The T50 entries above only add to existing entities. No entity needs deleting or renaming, and nothing touches `Memory Model`, `Graph Legend` or `Playbook`.

## What remains
- Re-run the graph reconcile above in a session that can use the memory tools.
- The orchestrator's own pre-gate steps (`db:generate`, `db:migrate`, `db:seed --expect-noop`). The `reviews` table already exists in the database I tested against.
- If the final gate trips on an admin Neon test (`create-owner.test.ts` or `settings.session.test.ts`), re-run it before suspecting T50.

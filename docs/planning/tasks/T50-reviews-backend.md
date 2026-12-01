---
id: T50
title: Reviews schema and public API
phase: 5-reviews
depends_on: [T02, T10]
gates: []
locks: [db-schema]
executor: claude
size: M
---
# T50 — Reviews backend

## Goal
Travellers can leave a review. Only reviews approved by staff are public. Tours expose their rating.

## Ownership
Claude track of session T50 (T41 is the Codex track).
- `packages/db/src/schema/reviews.ts` (new) and `packages/db/src/schema/index.ts` (one export line): the schema
  allowlist for this session
- `packages/db/src/reviews.ts` and `packages/db/src/reviews.test.ts` (new), `packages/db/src/index.ts`,
  `packages/db/src/types.ts` (`TourDTO.rating`, review DTOs), `packages/db/src/catalog.ts` and
  `packages/db/src/catalog.test.ts` (the rating aggregate)
- `apps/web/server/routes/reviews.ts` and `reviews.test.ts` (new), `apps/web/server/routes/index.ts` (one line)
- `apps/web/src/catalog-dto.test.ts`, only if the new `rating` field breaks its fixture

API code goes under `server/`, never `api/` (context.md → API architecture). Nothing under `apps/admin/**`.

## Migrations and the database
The orchestrator generates and applies the migration itself. After the Claude track, and before every verify
pass, it runs:

```
yarn workspace @cirrus/db db:generate --name T50_reviews
yarn workspace @cirrus/db db:migrate
```

- You write only the Drizzle schema in TypeScript. Do not run `db:generate`, `db:migrate`, `db:push` or
  `drizzle-kit`, and never write anything under `packages/db/drizzle/`.
- The migration is applied to the single pre-launch database (decisions.md → Mode). Tests create rows with unique
  values and delete exactly those rows. Do not read or print `packages/db/.env` or `DATABASE_URL`.
- Every constraint must be expressible in Drizzle, so the generated SQL needs no hand edits.

## Scope
1. **Schema** in `src/schema/reviews.ts`, then migration `<n>_T50_reviews`.
   - `review_status`: `pending | approved | hidden`.
   - `reviews` columns:
     - `id uuid pk`, `tour_id → tours on delete set null`
     - `name text` (1–80 characters), `country_code char(2) null` (ISO 3166-1 alpha-2, upper case)
     - `rating int check 1..5`, `text` (20–2000 characters), `trip_month text null` (`YYYY-MM`)
     - `email text null`, which is private and never returned publicly
     - `status default 'pending'`, `created_at`, `moderated_at null`, `moderated_by text null`
   - Index on `(tour_id, status, created_at desc)`.
2. **DB functions.**
   - `createReview`.
   - `listApprovedReviews({ tourSlug?, limit = 10, cursor })`.
   - `getTourRatings()`, returning `{ tourId: { average (1 decimal), count } }` for approved reviews.
3. **Public routes** (web).
   - `POST /api/reviews { tourSlug?, name, countryCode?, rating, text, tripMonth?, email? }`.
     - The tour must be published when given.
     - `tripMonth` cannot be in the future.
     - Responds `201 { status: "pending" }`.
   - `GET /api/reviews?tour=<slug>&cursor` returns approved reviews only, with no email. It is cached like the
     catalog.
4. **Catalog.** Add `rating: { average, count } | null` to `TourDTO` in `listPublishedTours`. Ratings come from
   one aggregate query, not one per tour.
5. **Tests.** Validation, the public list never containing pending or hidden reviews or emails, and the rating
   maths.

## Out of scope
Photos on reviews. The mock-up shows photo counts; leave that as a follow-up once T43 exists for the public site.

## Acceptance criteria
- [ ] The migration applies cleanly to the database.
- [ ] No public response contains `email`, `status` or a review that is not approved.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn workspace @cirrus/db test
yarn build
yarn check-types
yarn lint
yarn test
```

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

## Verify
```
yarn workspace @cirrus/db db:generate --name T50_reviews && yarn workspace @cirrus/db db:migrate
yarn build && yarn check-types && yarn lint && yarn test
```
After merge: gate H5.

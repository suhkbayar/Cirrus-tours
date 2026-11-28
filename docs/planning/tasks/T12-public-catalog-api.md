---
id: T12
title: Public catalog API with CDN caching
phase: 1-catalog
depends_on: [T02, T10]
gates: [H2]
locks: []
executor: claude
size: S
---
# T12 — Public catalog API

## Goal
The web gets every tour and gear item in one cached request.

## Scope
1. Routes in `apps/web/api/routes/catalog.ts`:
   - `GET /api/catalog` returns `{ tours: TourDTO[], gear: GearDTO[], generatedAt }`.
   - `GET /api/tours/:slug` returns `TourDTO`, or `404 TOUR_NOT_FOUND`. Draft and archived tours are not found.
2. Caching:
   - Responses use `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400`, so Vercel's CDN serves
     them and admin edits show up within about 5 minutes.
   - Errors use `no-store`.
3. Response size: keep `/api/catalog` under ~150 KB uncompressed with today's data. Measure and note it in the PR.
4. Tests: route-level tests through the router, with the DB functions mocked, for the 200, 404 and header cases.

## Out of scope
Using the API in the web (T13).

## Acceptance criteria
- [ ] On `yarn dev`, with the database seeded, `/api/catalog` returns 6 tours and 17 gear items.
- [ ] Cache headers are as specified.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
curl -s localhost:5173/api/catalog | head -c 400; curl -sI localhost:5173/api/catalog | grep -i cache-control
yarn build && yarn check-types && yarn lint && yarn test
```

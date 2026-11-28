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

## Ownership
- `apps/web/api/routes/catalog.ts`, `apps/web/api/routes/catalog.test.ts` (new) and `apps/web/api/routes/index.ts`
  (one registrar line)

No schema changes. Nothing under `packages/**` or `apps/web/src/**`. If a catalog query or DTO is missing from
`@cirrus/db`, stop and report it instead of adding it.

## Scope
1. Routes in `apps/web/api/routes/catalog.ts`:
   - `GET /api/catalog` returns `{ tours: TourDTO[], gear: GearDTO[], generatedAt }`.
   - `GET /api/tours/:slug` returns `TourDTO`, or `404 TOUR_NOT_FOUND`. Draft and archived tours are not found.
2. Caching:
   - Responses use `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400`, so Vercel's CDN serves
     them and admin edits show up within about 5 minutes.
   - Errors use `no-store`.
3. Response size: keep `/api/catalog` under ~150 KB uncompressed with today's data. Measure it in a DB test that
   calls the real `listPublishedTours()` and `listActiveGear()` (the catalogue was seeded in T10's session), and
   note the number in the handoff.
4. Tests: route-level tests through the router, with the DB functions mocked, for the 200, 404 and header cases.

## Out of scope
- Using the API in the web (T13).
- Starting a dev server or calling a URL. Those are human checks.

## Acceptance criteria
- [ ] The route tests pass: the 200 body shape, 404 `TOUR_NOT_FOUND` for an unknown, draft or archived slug, and
      both cache headers.
- [ ] The size test stays under 150 KB.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

Human checks after the run (not part of the gate):
- On `yarn dev`, `/api/catalog` returns 6 tours and 17 gear items.
- After deploy, `curl -sI https://cirrus-tours.vercel.app/api/catalog` shows the `s-maxage` header.

## Verification
Each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

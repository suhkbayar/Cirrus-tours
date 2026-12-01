---
id: T40
title: Admin tours API — CRUD, itinerary days, departures
phase: 4-tours-admin
depends_on: [T05, T10]
gates: []
locks: []
executor: claude
size: L
---
# T40 — Admin tours API

## Goal
Provide every write the tour list and editor (T41–T43) need, with validation and safe concurrent editing.

## Ownership
- `packages/db/src/admin-tours.ts` and `packages/db/src/admin-tours.test.ts` (new), and
  `packages/db/src/index.ts` (one export line)
- `packages/db/src/catalog.ts`: only for rule 10 (the public DTO price falls back to the minimum upcoming
  departure price)
- `apps/admin/server/routes/tours.ts` and `apps/admin/server/routes/tours.test.ts` (new), and
  `apps/admin/server/routes/index.ts` (one entry in `adminRoutes`)

No schema changes: every column this task needs exists since T10. Nothing under `apps/admin/src/**` (T41).
`packages/db/src/orders.ts` and the admin orders files belong to T22, the Codex track of this session.

## Scope
Put the DB functions in `packages/db/src/admin-tours.ts`, and the routes under `/api/admin/tours` in
`apps/admin/server/routes/tours.ts`.

1. **List.** `GET /tours?status` returns rows with:
   - id, slug, status, `nameEn`, region, days, `priceFromCents`
   - cover URL
   - next departure date and upcoming departure count
   - EN and MN completeness percentages
   - `updatedAt`
2. **Create.** `POST /tours { nameEn, region, days }`.
   - Creates a `draft`, with a slug from `nameEn` (ASCII-folded, kebab-case, unique with a `-2`, `-3`… suffix).
   - Returns the full tour.
3. **Read.** `GET /tours/:id` returns the full tour: every EN/MN field, photos, days (ordered), departures
   (including past ones, with `seatsLeft`), inclusions and `updatedAt`.
4. **Update.** `PUT /tours/:id` takes the full editable document: basics, pricing, inclusions and the ordered days
   array.
   - Days are matched by `id`. New ones have no id, and missing ones are deleted.
   - Write everything in one batch.
   - Concurrency: the body must carry the `updatedAt` it was loaded with. On mismatch, return `409 STALE_TOUR`:
     "This tour was changed by someone else. Reload to see their changes."
   - The slug can change only while the tour has never been published (`published_at is null`).
5. **Publish.** `POST /tours/:id/publish`. A tour needs all of these, otherwise `422 NOT_PUBLISHABLE` with
   `fields`:
   - `nameEn`, `typeEn`, `timingEn`, `introductionEn`
   - a region, `days > 0`, and at least one season
   - at least one photo, with `altEn` on every photo
   - at least one day, each with `titleEn` and `descriptionEn`

   `POST /tours/:id/unpublish` moves it back to `draft`.
6. **Duplicate.** `POST /tours/:id/duplicate` creates a draft copy: "<name> (copy)", a new slug, the same photo
   URLs and days, and no departures.
7. **Archive and restore.**
   - `DELETE /tours/:id` archives the tour, and `POST /tours/:id/restore` makes it a draft again. This supports
     the UI's Undo.
   - Hard delete is not offered. Bookings reference tours.
8. **Departures.**
   - `POST /tours/:id/departures { startDate, capacity, priceCents, noteEn? }`.
   - `PATCH /departures/:id`. Capacity cannot drop below `seats_taken`; that returns `409 CAPACITY_BELOW_TAKEN`.
   - `DELETE /departures/:id`. Rejected with `409 DEPARTURE_HAS_BOOKINGS` when a confirmed booking references it.
9. **Photos metadata** (the upload itself is T43):
   - `POST /tours/:id/photos { url, width, height, altEn, altMn? }` appends a photo.
   - `PUT /tours/:id/photos/order { ids }`.
   - `PATCH /photos/:id { altEn?, altMn? }`.
   - `DELETE /photos/:id` returns the URL, so the caller can delete the blob.
10. **Price.** When `priceFromCents` is null, the list and the public DTO show the minimum upcoming departure price.
11. **Completeness.** For each language, the share of the translatable fields (basics plus every day's title and
    description) that are non-empty.
12. **Tests.** Every rule above: slug generation, stale writes, publish validation, day diffing, capacity rules,
    duplicate and archive/restore.

## Acceptance criteria
- [ ] Editing a tour and publishing it shows the change on the web's `/api/catalog`, after the cache window.
- [ ] Two concurrent saves: the second gets 409, and nothing is lost silently.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

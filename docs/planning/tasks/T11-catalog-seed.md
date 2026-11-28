---
id: T11
title: Seed the catalog from the current static data
phase: 1-catalog
depends_on: [T10]
gates: []
locks: []
executor: codex
size: S
---
# T11 — Catalog seed

## Goal
The database starts with exactly the tours and gear the site shows today.

## Scope
1. Snapshot the data in `packages/db/seed/catalog-data.ts`.
   - Copy the six `tours`, the `photos` they use, and the 17 `gear` items from `apps/web/src/travel.ts` and
     `gear.ts`, as plain data.
   - Do **not** import from `apps/web`, because T13 deletes those arrays.
   - Add a header comment with the source commit hash.
2. Add `packages/db/scripts/seed-catalog.ts`, run with `tsx` (add it as a dev dependency), and the
   `"db:seed": "tsx scripts/seed-catalog.ts"` script.
3. Mapping:
   - Tour `id` becomes `slug`. Tours are seeded as `published`, with `published_at = now()`, and with the
     `sort_order` of their array position. `difficulty`, `max_group` and `price_from_cents` are null.
   - `photo` becomes the cover, `tour_photos` position 0, with URL `/photos/<file>.webp`.
   - Each itinerary stop becomes a `tour_days` row. Its photo becomes a `tour_photos` row (de-duplicated per tour
     by file) linked through `photo_id`.
   - Each gear item becomes `gear_items` with `photo_url = /gear/<id>.webp`.
   - No departures are seeded, and the `_mn` columns stay null.
4. **Idempotent and non-destructive.**
   - The seed inserts rows that are missing (by `slug` or `id`) and skips rows that exist. It never overwrites
     admin edits.
   - `--force` re-applies the snapshot to existing rows, and asks for confirmation unless `--yes` is passed.
   - Run everything for one tour in one batch, so a tour is never half-seeded.
5. Print a summary: inserted and skipped counts per table.

## Acceptance criteria
- [ ] Running `db:seed` twice in the database inserts the rows the first time and skips them all the second time.
- [ ] `listPublishedTours()` returns 6 tours whose names, days, seasons, itineraries and photo URLs equal the
      static data. Write this as a DB test that seeds the database.
- [ ] `listActiveGear()` returns 17 items with the same prices.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn workspace @cirrus/db db:seed && yarn workspace @cirrus/db db:seed   # second run: all skipped
yarn build && yarn check-types && yarn lint && yarn test
```
After merge: gate H6 (seed production, after H5 for T10).

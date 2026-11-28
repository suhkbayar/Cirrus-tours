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

You run after the Claude track (T10). It has written the catalog schema
(`packages/db/src/schema/catalog.ts`), the queries (`packages/db/src/catalog.ts`), and the `db:seed` script entry
with `tsx` in `packages/db/package.json`. Read those first and use their names. Do not run `yarn add`,
`yarn install`, `db:generate`, `db:migrate` or `db:seed`. After you, the orchestrator generates and applies the
migration and then runs `db:seed` itself.

## File allowlist
You may create or change only these files:

- `packages/db/src/seed/catalog-data.ts`
- `packages/db/src/seed/catalog.ts`
- `packages/db/src/seed/catalog.test.ts`
- `packages/db/scripts/seed-catalog.ts`

## Scope
1. **Snapshot.** Put the data in `packages/db/src/seed/catalog-data.ts`.
   - Copy the six `tours`, the `photos` they use, and the 17 `gear` items from `apps/web/src/travel.ts` and
     `gear.ts`, as plain data.
   - Do **not** import from `apps/web`, because T13 deletes those arrays.
   - Add a header comment with the source commit hash (`git rev-parse --short HEAD`).
2. **Seed logic.** Put it in `packages/db/src/seed/catalog.ts`.
   - Export `seedCatalog({ force = false }): Promise<SeedSummary>`, where `SeedSummary` holds inserted and
     skipped counts per table.
   - Do not export it from `src/index.ts`: apps never seed.
3. **Mapping.**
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
   - `force: true` re-applies the snapshot to existing rows.
   - Write everything for one tour in one batch (`db.batch` on the Neon HTTP driver), so a tour is never
     half-seeded.
5. **CLI.** Put it in `packages/db/scripts/seed-catalog.ts` (run by `yarn workspace @cirrus/db db:seed`).
   - Load `packages/db/.env` the way `drizzle.config.ts` does.
   - Call `seedCatalog` and print one summary line per table, `<table>: <n> inserted, <m> skipped`. Print no
     row data and no connection string.
   - `--force` asks for confirmation on the terminal unless `--yes` is also passed.
   - `--expect-noop` exits 1 when anything was inserted or updated. The gate uses it to prove that a second run
     changes nothing.
6. **Tests.** Put them in `packages/db/src/seed/catalog.test.ts`, as DB tests with `describeDb`.
   - Run `seedCatalog()`, then check that `listPublishedTours()` contains the six seeded slugs. Their names, days,
     seasons, itineraries and photo URLs must equal the snapshot.
   - Check that `listActiveGear()` contains the 17 seeded ids with the same prices.
   - A second `seedCatalog()` inserts nothing.
   - These rows are the real catalogue: the tests must **not** delete them.

## Out of scope
- Any file outside the allowlist, including `packages/db/package.json`, `yarn.lock`, the schema, the queries and
  everything under `apps/**` and `packages/db/drizzle/**`.
- Departures and Mongolian text.
- If something you need is missing (a query, a column, the `db:seed` script), stop and report it instead of
  working around it.

## Acceptance criteria
- [ ] The orchestrator's first `db:seed` inserts the rows, and `db:seed --expect-noop` exits 0 afterwards.
- [ ] The DB tests in item 6 pass.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Same session gate as T10:

```
yarn install --frozen-lockfile
yarn workspace @cirrus/db db:seed --expect-noop
yarn workspace @cirrus/db test
yarn build
yarn check-types
yarn lint
yarn test
```

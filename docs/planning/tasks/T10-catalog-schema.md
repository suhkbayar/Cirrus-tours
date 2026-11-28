---
id: T10
title: Catalog schema — tours, itinerary days, photos, departures, gear
phase: 1-catalog
depends_on: [T04]
gates: [D5]
locks: [db-schema]
executor: claude
size: M
---
# T10 — Catalog schema

## Goal
Move the data model behind `apps/web/src/travel.ts` and `gear.ts` into Postgres, shaped for the admin editor in
`docs/site 2/admin.html`.

This task runs as the Claude track of a session whose Codex track is [T11](T11-catalog-seed.md) (the seed).

## Ownership
- `packages/db/src/schema/catalog.ts` (new) and `packages/db/src/schema/index.ts` (one export line): the schema
  allowlist for this session
- `packages/db/src/catalog.ts`, `packages/db/src/catalog.test.ts`, `packages/db/src/types.ts`,
  `packages/db/src/index.ts`
- `packages/db/package.json`: add `tsx` as a dev dependency and the script
  `"db:seed": "tsx scripts/seed-catalog.ts"`, for T11 (Codex cannot install packages)
- `apps/web/src/travel.ts` and `apps/web/src/Planner.tsx`: only to re-export the moved constants
- `yarn.lock` (through `yarn workspace @cirrus/db add -D tsx` only)

## Migrations and the database
The orchestrator generates and applies the migration itself. After the Claude and Codex tracks, and before every
verify pass, it runs:

```
yarn workspace @cirrus/db db:generate --name T10_catalog
yarn workspace @cirrus/db db:migrate
yarn workspace @cirrus/db db:seed
```

- You write only the Drizzle schema in TypeScript. Do not run `db:generate`, `db:migrate`, `db:push` or
  `drizzle-kit`.
- Never write, edit or delete anything under `packages/db/drizzle/`, and do not list those files in your plan.
- The migration is applied to the single pre-launch database (decisions.md → Mode, owner-approved 2026-11-28).
  The DB tests run against it after that. Tests create rows with unique values and delete exactly those rows.
- Do not read or print `packages/db/.env` or `DATABASE_URL`.
- The schema must be expressible in Drizzle so the generated SQL needs no hand edits. A deferrable unique
  constraint is not, so for `tour_photos (tour_id, position)` use a plain unique index and document the two-step
  reorder in `catalog.ts`.

## Scope
Add the tables in `src/schema/catalog.ts`.

**Enums**
- `tour_region`: `gobi | altai | khuvsgul | central`. These match `regions` in `travel.ts`.
- `season`: `spring | summer | autumn | winter`.
- `tour_status`: `draft | published | archived`.
- `difficulty`: `easy | moderate | challenging`.

**`tours`**
- Identity and state: `id uuid pk`, `slug text unique not null` (the existing tour ids, used in URLs),
  `status tour_status default 'draft'`.
- Classification: `region tour_region not null`, `days int not null check > 0`, `seasons season[] not null`,
  `difficulty difficulty null`, `max_group int null check > 0`.
- Bilingual text: `name_en / name_mn`, `type_en / type_mn`, `timing_en / timing_mn`,
  `introduction_en / introduction_mn`. The `_en` columns are required.
- Pricing: `price_from_cents int null check >= 0`.
- Inclusions: `inclusions jsonb not null default '[]'`, an array of
  `{ kind: 'included' | 'excluded', textEn, textMn? }`.
- Housekeeping: `sort_order int not null default 0`, `created_at`, `updated_at`, `published_at null`.

**`tour_photos`**
- `id uuid pk`, `tour_id → tours on delete cascade`, `url text not null`, `alt_en text not null`,
  `alt_mn null`, `width int null`, `height int null`, `position int not null`.
- Unique on `(tour_id, position)`, deferrable, or reorder in two steps. Position 0 is the cover.

**`tour_days`**
- `id uuid pk`, `tour_id → tours cascade`, `position int not null`.
- Bilingual text: `days_label_en` (for example "Days 1–2") with `_mn`, `title_en/_mn`, `description_en/_mn`,
  `place_en/_mn`.
- Extras: `overnight_en/_mn null`, `drive_en/_mn null` (distance or drive time),
  `meals text[] not null default '{}'` (subset of `breakfast | lunch | dinner`).
- `photo_id → tour_photos on delete set null`.
- Unique on `(tour_id, position)`.

**`departures`**
- `id uuid pk`, `tour_id → tours cascade`, `start_date date not null`.
- `capacity int not null check > 0`, `seats_taken int not null default 0 check (seats_taken between 0 and
  capacity)`.
- `price_cents int not null check >= 0`, `note_en/_mn null`, `created_at`, `updated_at`.
- Index on `(tour_id, start_date)`.

**`gear_items`**
- `id text pk`, the existing slug ids that carts store.
- Bilingual text: `name_en/_mn`, `why_en/_mn`.
- `price_cents int not null check >= 0`, `photo_url text not null`.
- Flags and tags: `merch bool default false`, `essential bool default false`, `regions tour_region[] null`,
  `seasons season[] null`, `interests text[] null`.
- `active bool not null default true`, `sort_order int`, `created_at`, `updated_at`.

**Constants.** Put these in `@cirrus/db/types`:
- `REGIONS` (id and English name; move them from `travel.ts`'s `regions`, without photo or description).
- `SEASONS`.
- `INTERESTS` (move them from `interestOptions` in `Planner.tsx`).
- `MEALS`.

Re-export them from the web so its imports keep working.

**Queries.** Put these in `packages/db/src/catalog.ts`. All of them return English DTOs. Define the DTO types in
`@cirrus/db/types`, shaped to replace the web's current `Tour`, `ItineraryStop` and `GearItem`, with
`photo: { url, alt }` in place of `{ file, alt }`.
- `listPublishedTours()`: published tours with photos, days and upcoming departures
  (`start_date >= current_date`, with `seatsLeft = capacity - seats_taken`), ordered by `sort_order`, `name_en`.
- `getPublishedTourBySlug(slug)`.
- `listActiveGear()`.
- `getGearByIds(ids)`: active and inactive, so callers can tell "unavailable" apart.

Each list query issues at most 3 round trips. Use relational queries or batched selects, not N+1.

**Tests.** DTO mapping, the published-only filter, upcoming departures only, and the `seatsLeft` maths.

## Out of scope
- Seeding (T11, the Codex track), APIs (T12) and admin writes (T40).
- `orders` and its migration `0000_init`: untouched.

## Acceptance criteria
- [ ] The orchestrator's `db:generate` produces one new migration, and `db:migrate` applies it cleanly.
      `orders` is untouched.
- [ ] The DTO types compile against a quick type-level check that the current `tours[0]` from `travel.ts` maps onto
      `TourDTO` with only the photo shape changed. Write that check as a test.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
The orchestrator runs the migration steps above first. Then each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn workspace @cirrus/db db:seed --expect-noop
yarn workspace @cirrus/db test
yarn build
yarn check-types
yarn lint
yarn test
```

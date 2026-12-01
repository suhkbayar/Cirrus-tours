---
id: T44
title: Admin gear management
phase: 4-tours-admin
depends_on: [T43]
gates: []
locks: []
executor: codex
size: M
---
# T44 — Admin gear

## Goal
Staff manage the marketplace items: prices, text, photos, tags and availability.

## Ownership
Claude track of session T44 (T60 is the Codex track).
- `packages/db/src/admin-gear.ts` and `admin-gear.test.ts` (new), `packages/db/src/index.ts` (one export line)
- `apps/admin/server/routes/gear.ts` and `gear.test.ts` (new), `apps/admin/server/routes/index.ts`, and
  `apps/admin/server/routes/uploads.ts` only to validate the `gear/<id>/` prefix
- `apps/admin/src/pages/Gear.tsx` (new), `apps/admin/src/components/gear/**` (new), `apps/admin/src/App.tsx`

API code goes under `server/`, never `api/` (context.md → API architecture). No schema changes. T60 owns `Layout.tsx` and `Dashboard.tsx` in this session.

## Scope
1. **API** under `/api/admin/gear`:
   - `GET` lists all items, including inactive ones.
   - `POST { id, nameEn, whyEn, priceCents, … }` creates an item. The `id` is a slug the user can edit only at
     creation; validate it as `^[a-z0-9-]{2,40}$` and unique. Ids are permanent because carts store them.
   - `PUT /:id` updates the item with an `updatedAt` stale check, as in T40.
   - `PATCH /:id { active }`.
   - `PUT /order { ids }`.
2. **UI.** The Gear page (sidebar item exists):
   - A table: photo, name, price, tags (merch, essential, regions, seasons), and an Active toggle.
   - Drag to reorder.
   - An editor drawer:
     - EN/MN name and "why"
     - price in dollars
     - merch and essential switches
     - multi-selects for regions, seasons and interests, using `REGIONS`, `SEASONS` and `INTERESTS` from
       `@cirrus/db/types`
     - a single photo, uploaded with T43's pipeline using the `gear/<id>/` prefix
3. **Deactivating.** It hides the item from `/api/catalog`. Carts drop it on the next load (T13), and checkout
   rejects it (T20).
4. **Tests.** The id rules, the stale check and the active filter.

## Acceptance criteria
- [ ] A price change in the admin shows on the marketplace after the cache window. A cart that was open earlier
      gets `PRICE_CHANGED` at checkout and recovers (T21).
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

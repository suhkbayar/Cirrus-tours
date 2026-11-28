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

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
```

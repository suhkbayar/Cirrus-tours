---
id: T52
title: Admin review moderation
phase: 5-reviews
depends_on: [T05, T50]
gates: []
locks: []
executor: codex
size: S
---
# T52 — Review moderation

## Goal
Build the "Reviews" screen from `docs/site 2/admin.html`.

## File allowlist
Codex track of session T42. You may create or change only these files:

- `packages/db/src/reviews.ts` and `packages/db/src/reviews.test.ts` (admin list, status change, bulk approve)
- `apps/admin/server/routes/reviews.ts` and `reviews.test.ts` (new), `apps/admin/server/routes/index.ts` (one entry
  in `adminRoutes`)
- `apps/admin/src/pages/Reviews.tsx` (new), `apps/admin/src/App.tsx` (one route),
  `apps/admin/src/components/Layout.tsx` (the Reviews sidebar item)
- `apps/admin/src/lib/reviews.ts` and `reviews.test.ts` (new, optional)

API code goes under `server/`, never `api/` (context.md → API architecture). No schema changes. Reuse `ConfirmDialog` from T41. Do not run yarn or install packages. Anything outside this list is out of scope: report it instead.

## Scope
1. **API.**
   - `GET /api/admin/reviews?status&cursor` returns all fields, including email, plus counts.
   - `PATCH /api/admin/reviews/:id { status }` records `moderated_at` and `moderated_by`.
   - `POST /api/admin/reviews/approve-five-star` approves every pending 5-star review and returns the number
     approved.
2. **UI.** Add a Reviews sidebar item.
   - Tabs: Pending, Approved, Hidden.
   - Cards: initial avatar, name, country, stars, "tour · trip month", and the text.
   - Approve and Hide buttons. Each action shows a toast with Undo, which reverts the status.
   - "Approve all 5-star" with a confirm dialog that states the count.
   - Pending empty state: "All caught up. New reviews will show up here."
3. **Tests.** The bulk approve touches only pending 5-star reviews.

## Acceptance criteria
- [ ] Approving a review publishes it on the web, and hiding it removes it, after the cache window.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Same session gate as T42:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

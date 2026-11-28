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

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
```

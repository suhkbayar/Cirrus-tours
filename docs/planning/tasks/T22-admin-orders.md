---
id: T22
title: Admin orders — list, detail, status changes
phase: 2-orders
depends_on: [T05]
gates: []
locks: []
executor: codex
size: M
---
# T22 — Admin orders

## Goal
Staff can find orders, see everything needed to fulfil them, and move them through their statuses.

## File allowlist
This is the Codex track of session T40. You may create or change only these files:

- `packages/db/src/orders.ts` and `packages/db/src/orders.test.ts`
- `apps/admin/server/routes/orders.ts` and `apps/admin/server/routes/orders.test.ts` (new)
- `apps/admin/server/routes/index.ts` (one entry in `adminRoutes`, next to the T40 entry)
- `apps/admin/src/pages/Orders.tsx` (new) and `apps/admin/src/App.tsx` (replace the `orders` placeholder route)
- `apps/admin/src/lib/orders.ts` and `apps/admin/src/lib/orders.test.ts` (new, optional: pure helpers such as
  the allowed-transition table and the WhatsApp link)

Do not run yarn or install packages. No schema changes. Use the existing UI components in
`apps/admin/src/components/**` without changing them.

## Scope
1. **DB functions** in `packages/db/src/orders.ts`:
   - Extend `listOrders` with `status?`, a `q?` search (code, email or name, case-insensitive), cursor pagination
     on `(created_at, id)` with 25 per page, and the item count.
   - Add `countOrdersByStatus()`.
   - Add `transitionOrderStatus(code, to, userId)`, which enforces the allowed transitions:
     - `pending_payment → paid | cancelled`
     - `paid → fulfilled | cancelled`
     - `fulfilled` and `cancelled` are final
     - anything else returns `409 INVALID_TRANSITION`
2. **Admin API.**
   - `GET /api/admin/orders?status&q&cursor` returns `{ items, nextCursor, counts }`.
   - `GET /api/admin/orders/:code` returns the order with its items.
   - `PATCH /api/admin/orders/:code { status }`.
3. **Admin UI.** The Orders page (sidebar item exists):
   - Status tabs with counts: All, Awaiting payment, Paid, Fulfilled, Cancelled.
   - A search box.
   - A table: code, placed (relative time with the date on hover), customer, items, total, payment method,
     status badge.
   - "Load more" at the bottom.
   - Row click opens a detail panel with:
     - contact (mailto, tel, and a WhatsApp link from the phone digits)
     - delivery
     - items with unit prices
     - total and notes
     - status action buttons that offer only valid transitions, with a confirm dialog for `cancelled`
4. **Tests.** The transition table, search, and pagination stability.

## Acceptance criteria
- [ ] An order placed on the web appears at the top of "Awaiting payment" after a refresh.
- [ ] Invalid transitions cannot be triggered from the UI and are rejected by the API.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Same session gate as T40:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

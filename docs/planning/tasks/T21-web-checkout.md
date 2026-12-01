---
id: T21
title: Web checkout calls the orders API
phase: 2-orders
depends_on: [T13, T20]
gates: []
locks: []
executor: codex
size: S
---
# T21 — Checkout wiring

## Goal
Replace the `placeOrder` stub in `apps/web/src/api/orders.ts` with the real API. The checkout UX stays the same.

## Ownership
Claude track of session T21 (T14 is the Codex track).
- `apps/web/src/api/client.ts` (new: `apiFetch` and `ApiError`), `apps/web/src/api/orders.ts`
- `apps/web/src/Checkout.tsx`
- New tests under `apps/web/src/api/` or next to `Checkout.tsx`

Nothing under `apps/web/server/**` or `packages/**`. T14 owns `Site.tsx`, `TravelPages.tsx` and `Planner.tsx` in
this session.

## Scope
1. **`placeOrder(request)`.**
   - `POST /api/orders` with JSON.
   - On 201, return the `OrderConfirmation`.
   - Otherwise throw an `ApiError` that carries `status`, `code`, `message` and `fields`.
   - Use one shared `apiFetch` helper in `src/api/client.ts`, so T31 and T51 reuse it.
2. **`Checkout.tsx` error handling.**
   - `VALIDATION_FAILED`: show the field messages next to the matching inputs (`aria-describedby`, and focus the
     first invalid field), plus the existing summary error.
   - `PRICE_CHANGED`: call `useCatalog().refresh()`, keep the form values, and show the message above the summary
     so the visitor sees the new total before resubmitting.
   - `ITEM_UNAVAILABLE`: remove those items from the cart and explain which ones.
   - Network error or 5xx: "We couldn't place your order. Please check your connection and try again."
3. Delete the stub's fake delay, and its TODO comment.

## Acceptance criteria
- [ ] A successful checkout shows the real `CT-…` code, and the row exists in the database.
- [ ] Each error case above is reproducible and shows the specified UI.
      (`PRICE_CHANGED`: change a price in the database with the cart open.)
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

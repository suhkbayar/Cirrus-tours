---
id: T20
title: POST /api/orders with server-side pricing
phase: 2-orders
depends_on: [T02, T11]
gates: []
locks: []
executor: claude
size: M
---
# T20 — Orders API

## Goal
Checkout creates a real order. The server decides prices and the total, and the browser's numbers are only
checked against them.

## Scope
1. **Route.** `POST /api/orders` in `apps/web/api/routes/orders.ts`. The body is the existing `OrderRequest`, now in
   `@cirrus/db/types`.
2. **zod schema.**
   - `items`: 1–30 lines, unique ids, quantity an integer from 1 to 20 (matching `maxQuantity` in
     `gear-cart.ts`).
   - `contact.name`: 1–120 characters, trimmed.
   - `contact.email`: a valid email address, at most 254 characters.
   - `contact.phone`: 5–40 characters, digits, spaces, `+ - ( )` only.
   - `delivery`: `pickup`, or `hotel` with `address` (1–300 characters) and `date`.
   - `date`: `YYYY-MM-DD`, today or later in Asia/Ulaanbaatar time.
   - `payment`: `card | qpay | bank`.
   - `notes`: at most 2000 characters.
   - `expectedTotalCents`: an integer ≥ 0.
3. **Pricing.**
   - Look up every id with `getGearByIds`.
   - Unknown or inactive ids return `422 ITEM_UNAVAILABLE` with `fields["items.<index>"]`.
   - Compute the total from database prices.
   - If it differs from `expectedTotalCents`, return `409 PRICE_CHANGED`: "Some prices have changed. Please
     review your cart." Do not create the order.
4. **Create.** Call `createOrder` with each item's name and unit price from the database. Respond
   `201 { orderId: <code>, status: "pending_payment" }`, which matches the existing `OrderConfirmation`.
5. **Tests.**
   - The happy path. Mock DB functions in the route tests, and add one DB test in the database.
   - Every validation failure.
   - An unknown item, an inactive item, and a price mismatch.
   - A hotel date in the past.

## Out of scope
Emails (T23), rate limiting and honeypot (T70), and payments (D4).

## Acceptance criteria
- [ ] A request with a tampered `expectedTotalCents` or tampered quantities can never store a total that differs
      from the database prices.
- [ ] The response never echoes contact details back.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
curl -s -XPOST localhost:5173/api/orders -H 'content-type: application/json' -d '{"items":[]}'   # 422
```

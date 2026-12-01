---
id: T23
title: Order confirmation and staff notification emails
phase: 2-orders
depends_on: [T06, T07, T20]
gates: [H3]
locks: []
executor: codex
size: S
---
# T23 — Order emails

## Goal
After checkout, the customer gets a confirmation and staff get a notification. The checkout page already promises
"A confirmation and payment details will be sent to …".

## Ownership
Claude track of session T23 (T33 is the Codex track).
- `apps/web/server/emails/order.ts` and its tests (new)
- `apps/web/server/routes/orders.ts` and `orders.test.ts`
- `apps/web/package.json` and `yarn.lock`: add the `@cirrus/email` workspace dependency

API code goes under `server/`, never `api/` (context.md → API architecture). Read the settings with `getSettings()` from `@cirrus/db`. Nothing under `packages/**`.

## Scope
1. **Templates** in `apps/web/server/emails/order.ts`, using `renderLayout` and `escapeHtml` from `@cirrus/email`.
   - **Customer email:** subject "Your Cirrus Tours order CT-…".
     - Body: the items, quantities and line totals, the total, and the delivery method (with hotel address and
       date).
     - Next steps by payment method:
       - `bank`: the transfer details from `bankTransferDetails`, with the order code as the payment reference.
       - `card` and `qpay`: "We'll email you a secure payment link shortly."
     - Text and HTML versions.
   - **Staff email:** to `notifyEmails`, subject "New order CT-… · $total". It links to
     `<adminUrl>/orders?code=CT-…`.
2. **Sending.** After `createOrder` succeeds, send both with `afterResponse`, so the 201 is not delayed.
   - A failed send is logged as `order email failed code=CT-…` and is never surfaced to the customer.
3. **Tests.** Template snapshots, with escaping of a hostile name. The route test checks that `sendEmail` is called
   twice with the right recipients.

## Acceptance criteria
- [ ] With no `RESEND_API_KEY`, checkout still succeeds, and two `[email:dev]` lines are logged.
- [ ] Customer-supplied text is escaped in the HTML.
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

Real sending needs H3.

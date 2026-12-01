---
id: T33
title: Booking acknowledgement and staff notification emails
phase: 3-bookings
depends_on: [T06, T07, T30]
gates: [H3]
locks: []
executor: codex
size: S
---
# T33 — Booking emails

## Goal
The traveller gets an acknowledgement with their reference, and staff are notified immediately.

## File allowlist
Codex track of session T23. You may create or change only these files:

- `apps/web/server/emails/booking.ts` and `apps/web/server/emails/booking.test.ts` (new)
- `apps/web/server/routes/bookings.ts` and `apps/web/server/routes/bookings.test.ts`

Follow `apps/web/server/emails/order.ts` from the Claude track. Do not run yarn or install packages. Anything outside this list is out of scope: report it instead.

## Scope
Follow T23's pattern, in `apps/web/server/emails/booking.ts`.

1. **Traveller email.** Subject "We've received your trip request BK-…".
   - Body: a summary of the trip (journey, dates, travellers, interests, gear wish-list) and what happens next.
   - `replyTo` is the first `notifyEmails` address.
   - For a gift: "Thanks for planning a gift journey…".
2. **Staff email.** Subject "New trip request BK-… · <journey> · <n> travellers". It links to
   `<adminUrl>/bookings?code=BK-…`.
3. **Sending.** Both are sent with `afterResponse` after `createBooking` succeeds. Failures are logged, never
   surfaced.
4. **Tests.** Template snapshots (inbound with a tour, outbound, gift), escaping, and the recipients.

## Acceptance criteria
- [ ] A submission without `RESEND_API_KEY` logs two `[email:dev]` lines and still returns 201.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Same session gate as T23:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

Real sending needs H3.

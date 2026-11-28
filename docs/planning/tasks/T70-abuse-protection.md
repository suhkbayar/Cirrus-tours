---
id: T70
title: Rate limits and spam protection on public POSTs
phase: 7-hardening
depends_on: [T20, T30, T50]
gates: []
locks: [db-schema]
executor: claude
size: S
---
# T70 — Abuse protection

## Goal
The public forms (orders, bookings, reviews) cannot be flooded, and simple bots are filtered out.

## Scope
1. **Schema.** Add `rate_limits (key text pk, count int, expires_at timestamptz)`, then migration
   `<n>_T70_rate_limits`.
2. **Limiter.** `rateLimit({ bucket, limit, windowSeconds })` in `@cirrus/server`, backed by `@cirrus/db`.
   - The key is `sha256(bucket + clientIp + RATE_LIMIT_SALT)`, so raw IPs are never stored.
   - `clientIp` is the first entry of `x-forwarded-for`.
   - Use one atomic `insert … on conflict do update` that resets the count when the window has expired.
   - Over the limit, return `429 RATE_LIMITED` ("Too many requests. Please try again in a few minutes.") with a
     `Retry-After` header.
   - About 1% of calls delete expired rows.
3. **Limits.**

   | Route | Limit |
   |---|---|
   | orders | 5 per 10 min |
   | bookings | 5 per 10 min |
   | reviews | 3 per hour |

   The admin sign-in is already limited by T05.
4. **Honeypot.**
   - Add a hidden `website` field to the three web forms: visually hidden, `tabindex=-1`, `autocomplete=off`.
   - The routes accept the field. When it is non-empty, they return the normal success shape with a fake
     reference and store nothing.
5. Add `RATE_LIMIT_SALT` to `.env.example` and to context.md's env table.
6. **Tests.** The window maths, the reset after expiry, the 429 with `Retry-After`, and the honeypot path storing
   nothing.

## Acceptance criteria
- [ ] The sixth order within 10 minutes from one IP gets 429.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
```
After merge: gate H5.

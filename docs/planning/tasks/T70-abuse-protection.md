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

## Ownership
- `packages/db/src/schema/rate-limits.ts` (new) and `packages/db/src/schema/index.ts` (one export line): the schema
  allowlist for this session
- `packages/db/src/rate-limits.ts` and its tests (new), `packages/db/src/index.ts`
- `packages/server/src/rate-limit.ts` and its tests (new), `packages/server/src/index.ts`,
  `packages/server/package.json` and `yarn.lock` (the `@cirrus/db` dependency)
- `apps/web/server/routes/orders.ts`, `bookings.ts`, `reviews.ts` and their tests
- `apps/web/src/Checkout.tsx`, `apps/web/src/Planner.tsx`, `apps/web/src/components/reviews/**` (the honeypot)
- `docs/planning/context.md` (the env table)

API code goes under `server/`, never `api/` (context.md → API architecture). The table is `rate_limits`, separate from Better Auth's `rate_limit`. Agents cannot write `.env*`
files: list `RATE_LIMIT_SALT` in the handoff for the human to add to `.env.example` and Vercel.

## Migrations and the database
The orchestrator generates and applies the migration itself. After the Claude track, and before every verify
pass, it runs:

```
yarn workspace @cirrus/db db:generate --name T70_rate_limits
yarn workspace @cirrus/db db:migrate
```

- You write only the Drizzle schema in TypeScript. Do not run `db:generate`, `db:migrate`, `db:push` or
  `drizzle-kit`, and never write anything under `packages/db/drizzle/`.
- The migration is applied to the single pre-launch database (decisions.md → Mode). Tests create rows with unique
  values and delete exactly those rows. Do not read or print `packages/db/.env` or `DATABASE_URL`.
- Every constraint must be expressible in Drizzle, so the generated SQL needs no hand edits.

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

After the run, by the human: add `RATE_LIMIT_SALT` to both Vercel projects.

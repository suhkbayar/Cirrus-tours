STATUS: DONE

# T70 verify (step 5): rate limits and honeypot on the public POSTs

I did not change any source file. The orchestrator's migration `0006_T70_rate_limits` was already applied when I ran the gates.

## Commands I ran (all from the repo root, all exit 0)

| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | ok, "Already up-to-date" |
| `yarn workspace @cirrus/db test` | 10 files, 256 passed, 0 skipped. This includes the 9 `rate_limits` tests against the migrated DB, so the SQL ran for real |
| `yarn build` | 5/5 successful |
| `yarn check-types` | 8/8 successful |
| `yarn lint` | 2/2 successful |
| `yarn test` | 8/8 tasks. email 20, server 63, web 320 (21 files), db 256, admin 338 passed and 5 skipped |

The 5 skipped tests are in `apps/admin/server/routes/staff.test.ts`. That file is outside T70, and the skips are not new from this task.

## Acceptance criteria

1. **The sixth order from one IP gets 429: met.**
   - `apps/web/server/routes/orders.test.ts:553` has a mock that counts up like the real table. It expects `[201, 201, 201, 201, 201, 429]`.
   - The 429 carries `retry-after` (line 544, value `321`) and code `RATE_LIMITED`.
   - Bookings (line 532) and reviews (line 364, 3 allowed then 429) have the same test.
   - The real SQL window maths is covered by `packages/db/src/rate-limits.test.ts`, which passed against the migrated DB.
2. **Root build, check-types, lint and test pass: met** (table above).

## Scope items

- **Schema:** `packages/db/src/schema/rate-limits.ts` defines `rate_limits(key text pk, count integer not null, expires_at timestamptz not null)` plus the index `rate_limits_expires_at_idx`. The generated `0006_T70_rate_limits.sql` matches it exactly (table and index, no hand edits). `schema/index.ts` has the one export line. The table is separate from Better Auth's `rate_limit`.
- **DB layer:** `consumeRateLimit` is one `insert ... on conflict (key) do update`.
  - Count and expiry reset when `expires_at <= now()`, otherwise count + 1 with the expiry kept.
  - It uses the database clock only.
  - `retryAfterSeconds` is `greatest(1, ceil(...))`.
  - `windowSeconds <= 0` or non-finite throws.
- **Limiter:** `packages/server/src/rate-limit.ts`.
  - The key is `sha256(bucket + ip + salt)` as hex, and the raw IP is never stored or logged.
  - The IP is the first `x-forwarded-for` entry, and a missing header gives the shared `unknown` client.
  - Over the limit it throws `HttpError(429, 'RATE_LIMITED', 'Too many requests. Please try again in a few minutes.')` with `retry-after`.
  - About 1% of calls delete expired rows, inside a try/catch.
  - It fails open when the counter query fails and logs only the error name and the bucket.
  - A missing salt warns once and hashes with an empty salt.
- **Limits:** orders 5/600 s, bookings 5/600 s, reviews 3/3600 s. `limit(context)` is the first statement of each POST handler, before `readJson`. `GET /api/reviews` is not limited.
- **Honeypot:**
  - The `website` field is optional with max 500 in each zod schema.
  - A non-blank value returns 201 with `cache-control: no-store` and a fake `CT-`/`BK-` reference (the real alphabet, so no 0/O/1/I). Reviews return `{status:'pending'}`.
  - `website` is split out of the parsed body, and the tests assert it never reaches `createOrder`, `createBooking` or `createReview`.
  - On that path there is no gear lookup, no store and no email.
  - A blank or whitespace `website` is treated as a real submission (tested).
- **Forms:** `Checkout.tsx:224`, `Planner.tsx:694` (inside `!confirmation`) and `ReviewDialog.tsx:234` each have `<div className="visually-hidden" aria-hidden="true"><input name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" /></div>`. Each reads it from `FormData` and sends it through a locally widened type, `X & { website?: string }`. `.visually-hidden` exists in `index.css:1131`.
- **Docs:** `context.md:152` has the `RATE_LIMIT_SALT` row. `AUTONOMOUS-DECISIONS.md` has 7 T70 entries (lines 494-530) in the required format.
- **Dependency:** `packages/server/package.json` has `"@cirrus/db": "*"`. `yarn install --frozen-lockfile` passes. The large `yarn.lock` diff comes from earlier tasks, not T70.
- **Ownership:** I found no T70 change outside the allowlist, and nothing under `packages/db/drizzle/` was edited by the Claude track. The 0004 to 0006 files there belong to the orchestrator.

## Findings (none block)

1. **Autofill risk for the honeypot (low).** The field is named `website`. Some browsers autofill a field with that name even with `autocomplete="off"`. A real customer would then get a fake 201 and no order, with no sign that anything went wrong. A less guessable name, or a check on the field's timing, would be safer. Consider this before launch.
2. **Checkout 429 message (low).** `classifyOrderError` falls through to the generic retry message. It does not show the server's "Too many requests" text, because `checkout-errors.ts` is outside the T70 allowlist. A follow-up could map 429 to its own message.
3. **Counts before validation (by design, recorded in AUTONOMOUS-DECISIONS).** A customer who fixes validation errors more than 5 times in 10 minutes will be blocked.
4. **Honeypot after validation.** A bot that sends invalid fields still gets 422, not the fake 201. Fine.
5. **Not tested live.**
   - I did not check the real limit behind Vercel's `x-forwarded-for` (gate H2 rewrite behaviour). A wrong first entry could group many clients, or none, into one bucket.
   - I did not check a real browser submit of the three forms. The form changes have no render tests.
6. **Test hygiene.** The DB cleanup test calls `deleteExpiredRateLimits`, which also removes any other expired rows in the table. This is harmless. I did not query for rows left behind.

## What remains for the human

- Add `RATE_LIMIT_SALT` (a long random string) to `apps/web/.env.example` and `apps/admin/.env.example` (agents cannot write `.env*`), and to the Vercel web project. The admin project is optional. Without it the limiter still works, but keys are hashed with an empty salt.
- After deploy, check that six quick POSTs to `/api/orders` from one client get a 429. Also submit each of the three forms once in a browser.

## Pending graph writes (the graph was not called)

- **Decision: Cirrus API routes use @cirrus/server toolkit:** add an observation (2026-12-02 T70 verify DONE).
  - `packages/server/src/rate-limit.ts` exports `rateLimit`, `isHoneypotTripped`, `fakeReference` and the `RateLimitOptions` type.
  - `@cirrus/server` now depends on `@cirrus/db`.
  - The key is sha256(bucket + first `x-forwarded-for` + `RATE_LIMIT_SALT`).
  - The limiter counts before validation, fails open, and uses a shared `unknown` bucket.
  - Limits: orders 5/600 s, bookings 5/600 s, reviews 3/3600 s.
  - The web route tests mock `consumeRateLimit` and `deleteExpiredRateLimits`.
  - Verified: db 256, server 63, web 320, email 20 and admin 338 (5 skipped) pass, and build, check-types and lint exit 0.
  - Minor: the `website` field name may be autofilled by browsers, and checkout shows a generic message on 429.
- **Decision: Cirrus db schema modules and DB test harness:** add an observation.
  - `schema/rate-limits.ts` defines `rate_limits` (exported as `rateLimits`, separate from `authRateLimit`) with the index `rate_limits_expires_at_idx`.
  - `packages/db/src/rate-limits.ts` has `consumeRateLimit` (one atomic upsert on the database clock) and `deleteExpiredRateLimits`.
  - Migration `0006_T70_rate_limits` matches the schema, and 9 DB tests pass against it.
- **New convention (Convention):** the honeypot field is `website`. It is split out after validation, never stored, and a bot gets a fake 201 with a made-up reference.
- **Confidence sidecar:** add or refresh the `confidence.jsonl` rows for the two entities above in the same pass.

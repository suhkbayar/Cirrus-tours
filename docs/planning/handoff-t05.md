STATUS: DONE

# T05 verify (step 5): admin authentication and roles

Verifier: a separate agent from the one that wrote the code. I changed no source files. My only writes are this file (and a `confidence.jsonl` edit that I reverted, see Graph).

## Gate commands (run by me, from the repo root)
| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0, "Already up-to-date" |
| `yarn build` | 5/5 tasks successful (admin Vite build ok) |
| `yarn check-types` | 7/7 tasks successful |
| `yarn lint` | 2/2 tasks successful |
| `yarn test` | exit 0, 7/7 tasks. `@cirrus/admin`: 10 files, 74 tests passed, against the database (log: /tmp/t05-test.log) |

I did not run `db:generate`, `db:migrate`, `db:seed` or `create-owner`. The migration files `0002_T05_auth.sql` and its snapshot exist. The tests ran against a migrated database, so the T05 tables are present there.

## Acceptance criteria
1. **No session gives 401, and the SPA redirects to `/login`.** Met. `api/index.ts` line 9: `router.use('/api/admin', requireSession)`. `session.test.ts` "returns 401 UNAUTHENTICATED without a session, for any admin path" passes. `RequireAuth.tsx` handles the redirect (read in the earlier pass, not tested in a browser).
2. **Staff get 403 on owner-only routes, and owners get through.** Met. `api/index.ts` line 10: `router.use('/api/admin/staff', requireOwner)`. Tests "lets an owner in…" and "gives staff 403…" pass.
3. **Sign-up is rejected.** Met. `auth.ts` has `emailAndPassword.disableSignUp: true`, and `role` and `disabled` use `input: false`. `routes/auth.test.ts` passes.
4. **Sign-in is rate limited.** Met. `auth.ts` has `rateLimit.storage: 'database'` and `/sign-in/email: {window: 60, max: 5}`. The 401-then-429 test in `routes/auth.test.ts` passes.
5. **The last owner cannot be demoted or disabled.** Met. `lib/users.ts` `updateStaff` guards with a single `UPDATE … WHERE`, and returns 409 `LAST_OWNER` (404 for an unknown id). The `staff.test.ts` cases pass.
6. **Tests cover `requireSession`, `requireOwner` and the last-owner rule against the DB.** Met: `session.test.ts` (7), `staff.test.ts`, `routes/auth.test.ts`, `create-owner.test.ts`, `settings.session.test.ts`.
7. **Root build, check-types, lint and test pass.** Met (table above). The migration applying cleanly was exercised by the DB tests.

## Contract and standards
- **Router and error shape:** the code follows `@cirrus/server`: `HttpError`, `router.use` guards, `.js` import suffixes.
- **Deviation, already recorded:** the user is exposed as `context.locals.user` plus `currentUser(context)`, not `context.user`, because `packages/server` is outside T05's ownership. It is recorded in `AUTONOMOUS-DECISIONS.md`.
- **Ownership:** auth code is under `apps/admin/**`, `packages/db/src/schema/auth.ts` and one line in `schema/index.ts`. Nothing under `packages/db/drizzle/` was written by the Claude or Codex track. Those files are the orchestrator's.
- **No raw-query counts** are stated in this task.

## Review findings (none blocking)
1. **`getAuth()` without `DATABASE_URL`:** `getDb()` throws a plain error, so the response is a generic 500, not 503. The 503 `AUTH_NOT_CONFIGURED` covers only `BETTER_AUTH_SECRET` (missing or under 32 characters) and, in production, `BETTER_AUTH_URL`. Logs name the variable and never print its value.
2. **Last-owner race:** the Neon HTTP driver has no interactive transactions, so two simultaneous demotions of two different owners could both pass. This is recorded and accepted.
3. **`vite.config.ts` loads `packages/db/.env` in test mode** through `process.loadEnvFile`. It never overrides set variables. This is the same pattern as T04 and is recorded. `BETTER_AUTH_*` are fixed test values.
4. **`createUser` stores `emailVerified: true`** for staff made by an owner. That is intended: no email flow exists yet.
5. **Both clean-ups from the Claude track are in place:** `deleteRateLimitFor` matches `LIKE '<ip>|%'`, and `Staff.tsx` asks `window.confirm` before an owner disables or demotes themselves.

## Not checked
- Gate H2: whether Vercel keeps the original `/api/auth/*` path after the `/api/(.*)` to `/api` rewrite. This is the first code that depends on it.
- Better Auth on the real Postgres adapter beyond what the DB tests exercised, and the SPA in a browser (cookie name and `Secure` behaviour on a deployed preview).
- `db:seed --expect-noop` and the `create-owner` script itself (orchestrator and human only).

## What remains (human or later tasks)
- **Human checks:**
  - `yarn dev` in `apps/admin`: sign in, sign out, confirm a staff user cannot open Staff.
  - Set `BETTER_AUTH_SECRET` (32 or more characters) and `BETTER_AUTH_URL` in the `cirrus-tours-admin` Vercel project.
  - Gate H8: run `create-owner` for the first owner.
- **Follow-up (needs T06 email):** password reset by email. Until then, `create-owner --reset-password` resets a password, and also promotes that user to owner.

## Graph
- **Not done: the graph write was blocked.** `mcp__phi-memory__add_observations` is rejected in unattended runs by a PreToolUse hook ("not on the allow list for unattended runs"), so I did not retry or work around it. I also reverted my `confidence.jsonl` edit for `Decision: Cirrus admin auth (Better Auth, owner/staff roles)`, so the sidecar and graph stay consistent (row unchanged: conf V, 2026-11-28).
- **Pending observation for the next interactive session** (add it, then set the row to `on: 2026-12-01`, `method: code-read+tests`): "2026-12-01 T05 re-verify (DONE): install --frozen-lockfile, build, check-types, lint and root test all exit 0; @cirrus/admin test 10 files / 74 tests pass against the DB. Rate-limit cleanup uses LIKE '<ip>|%'; Staff.tsx confirms before an owner disables or demotes self. Not run: db:* steps, create-owner; H2 unverified."
- **Ask first:** nothing.

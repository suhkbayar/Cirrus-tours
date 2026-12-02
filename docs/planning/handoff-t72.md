STATUS: DONE

# T72 verify: developer setup and operations runbook

Verified by a separate agent on 2026-12-02. I changed no source files. My only writes are this file. The three
AUTONOMOUS-DECISIONS.md entries for T72 were already there from the writing step.

## Gate commands (run by me from the repo root)

| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0, "Already up-to-date" |
| `yarn build` | exit 0 (5 of 5 tasks cached, FULL TURBO) |
| `yarn check-types` | exit 0 |
| `yarn lint` | exit 0 (2 of 2 cached) |
| `yarn test` | exit 0 (8 of 8 cached). The replayed log shows admin 338 passed, 5 skipped (the DB-only tests) |

Caveat: turbo replayed all of these from cache. That is valid, because T72 changes only `.md` files, which are not
turbo inputs, and the cache key covers all the code. It does mean I did not re-execute the test suites in this run.

## Acceptance criteria

1. **Fresh clone reaches a working `yarn dev` from `readme.md` alone.** Not run: the fresh-clone worktree check is the
   human's, and I may not read `.env` files. Checked statically instead. Each of these exists:
   - Root scripts `dev`, `build`, `check-types`, `lint`, `test`, `e2e`. `engines.node` is `>=22`.
   - `apps/web/.env.example`, `apps/admin/.env.example`, `packages/db/.env.example`.
   - `yarn workspace @cirrus/admin create-owner` (flags `--email`, `--name`, `--reset-password`).
   - `packages/{db,server,email}` each have a `dev` script that runs `tsc --watch`, and `build` runs tsc. This backs the
     readme's "run `yarn build` first, because the apps use the packages' `dist/`" step.
   - Web and admin both build with `tsc --noEmit && vite build`, so "type-checks first" is true.
   - I did not open the `.env.example` files (env-file rule). So which variables each file lists is unchecked. The
     readme's "Needs" column comes from the code and the graph: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`.
   - Status: met on static evidence. The human check is still pending.
2. **Every env var used in code appears in the runbook and context.md.**
   `grep -rhoE "process\.env\.[A-Z_0-9]+" apps packages e2e --exclude-dir=node_modules --exclude-dir=dist ...` gives 16
   names: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `BLOB_READ_WRITE_TOKEN`, `CI`, `DATABASE_URL`, `DATABASE_URL_TEST`,
   `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_ADMIN_URL`, `E2E_DB_HOST_ALLOW`, `E2E_FORWARDED_FOR`, `E2E_WEB_URL`,
   `EMAIL_FROM`, `NODE_ENV`, `RATE_LIMIT_SALT`, `RESEND_API_KEY`. The three `VITE_*` fallbacks
   (`apps/web/src/lib/site-settings.ts`) come on top of that, for 19 in total. A word-bounded grep for all 19 names finds
   19 distinct names in `docs/runbook.md` and 19 in `docs/planning/context.md`. Met.
   (Note: the task's own grep covers `apps packages` only. This one also covers `e2e`, which is stricter.)
3. **context.md "Repo layout" and "Environment variables" match the final state.** Verified against the tree:
   - Migrations 0000 to 0006 exist, and the last is `0006_T70_rate_limits`.
   - `packages/db/src/schema/` has catalog, orders, bookings, reviews, settings, auth and rate-limits.
   - All the listed db query modules exist. `scripts/seed-catalog.ts` and `scripts/e2e-cleanup.ts` exist.
   - Web has `server/emails/{order,booking}`. Admin has `server/auth.ts` and `server/lib/{session,users,upload-target}`.
   - `apps/web/src/catalog.tsx` exists. `/api/tours/:slug` is not called from `apps/web/src` (grep: no hits).
   - `e2e/env.ts` sets `E2E_FORWARDED_FOR` to `203.0.113.x`.
   - `useSecureCookies: process.env.NODE_ENV === 'production'` is in `apps/admin/server/auth.ts`.
   - The stale `AUTH_SECRET` row is gone, replaced by `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`.
   - "Product" and "Infrastructure" were left alone, as the task's ownership requires.
   - Met.
4. **Runbook sections.** All requested sections exist, in order: Deploying, Database, Rollback, Accounts, Settings and
   email, Backups, Health, Secrets, Launch checklist. An env-var reference table comes after them.
   - Region `sin1`, `turbo run build`, and the admin `X-Robots-Tag` and no-store headers match the two `vercel.json` files.
   - Seed flags match `scripts/seed-catalog.ts`: `--force`, `--yes`, `--expect-noop`, and the refusal without a TTY.
   - `e2e:cleanup` matches its script: the `e2e+%@example.com` and `E2E %` patterns, the host guard against
     `E2E_DB_HOST_ALLOW`, and exit code 1.
   - Rate limits match the code: orders and bookings 5 per 600 s, reviews 3 per 3600 s. Table `rate_limits` exists.
   - `[email:dev]` log, the `EMAIL_FROM is not set` error, `RATE_LIMIT_SALT` warn-once behaviour, and the admin `/api/health` route all exist.
   - `PATCH /api/admin/staff/:id` accepts only `role` and `disabled`, so the "no reset route" claim holds.
   - `create-owner --reset-password` exists. The runbook's workaround (reset, demote straight away, then hand over the
     password) is accurate. It correctly warns that this also makes the person an owner and re-enables a disabled
     account.
   - The launch checklist covers every item in `decisions.md` → Launch switch (H1, migrations by a human, clean-up, H7, H3, H8
     rotation), plus the task's test order and booking, which it deletes via `e2e:cleanup`. That is the right path
     because the admin has no order or booking delete.
   - D6 (backups) is handled as "option 1: rely on Neon restore, upgrade the plan before launch". It forbids customer
     data in public artifacts.
   - Met.

## Review findings (none blocking)

1. **Unverifiable dashboard facts are marked as such.** Root directories, Ignored Build Step (`npx turbo-ignore`),
   Instant Rollback availability, Neon restore window, Resend domain status and Vercel–Neon integration rotation
   behaviour are each flagged "confirm in the dashboard". That is the honest treatment. They remain unverified.
2. **The `.env.example` files are not updated.** No example lists `RATE_LIMIT_SALT`, `RESEND_API_KEY` or `EMAIL_FROM`.
   The runbook table covers them instead. This is correct under the ownership list, and it is recorded in
   AUTONOMOUS-DECISIONS. A later task could add them.
3. **`readme.md` and `context.md` repeat the env list.** Adding a variable means updating the runbook table and context.md
   by hand. context.md says this and gives the grep. Acceptable.
4. **Working tree.** `git status` shows a lot of uncommitted changes from earlier phases (apps, packages, `yarn.lock`).
   These are outside T72, so I cannot separate "T72 only" in the diff. The files T72 owns (`readme.md`,
   `docs/runbook.md`, `docs/planning/context.md`, AUTONOMOUS-DECISIONS.md) are the only docs touched by it. No code file
   shows a T72-specific edit.
5. **Decisions file.** AUTONOMOUS-DECISIONS.md has three T72 entries, in the required format: staff password reset
   without a route, Vercel/Neon/Resend settings the repo cannot show, and what T72 leaves unchanged.

## What remains (for the human or orchestrator)

- **Fresh-clone check:** `git worktree add /tmp/cirrus-fresh main`, `yarn`, `yarn build`, then `yarn dev` with env
  values. T72 is not committed yet, so commit it first or the worktree will not contain the new docs.
- Confirm in the dashboards every item marked "confirm in the dashboard" in the runbook.
- Run `yarn e2e` (T71's pending check).
- Optionally add the missing variables to the `.env.example` files in a later task.

## Pending graph writes (memory graph was unavailable this run)

- Add observations to `Decision: Cirrus API routes use @cirrus/server toolkit`, or a new `Decision: Cirrus runbook and
  docs` entity, after checking for a similar name first:
  - 2026-12-02 T72 verify (DONE): `readme.md` and `docs/runbook.md` are written. `docs/planning/context.md` Repo layout and
    Environment variables are updated. 19 env names are covered in both docs: 16 `process.env.*` names plus 3 `VITE_*` fallbacks.
  - Convention: a new env var needs a row in the runbook's "Environment variables reference" table and in context.md.
    Check with `grep -rhoE "process\.env\.[A-Z_0-9]+" apps packages e2e --exclude-dir=node_modules --exclude-dir=dist | sort -u`.
  - Staff password reset by hand is `create-owner --reset-password`, then demote at once on the Staff page. There is no reset route.
  - Test orders and bookings are removed only with `e2e:cleanup` (needs `E2E_DB_HOST_ALLOW`).
  - Unverified: Vercel root directories, Ignored Build Step, Instant Rollback, Neon restore window, Resend domain.
- Matching `confidence.jsonl` row to be written with the entity (suggested `conf` for the dashboard-only claims: unverified).

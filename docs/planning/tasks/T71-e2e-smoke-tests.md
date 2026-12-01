---
id: T71
title: Playwright smoke tests for the main flows
phase: 7-hardening
depends_on: [T21, T31, T32, T51]
gates: []
locks: []
executor: codex
size: M
---
# T71 — End-to-end smoke tests

## Goal
One command checks that the money paths and the staff paths work end to end, against `yarn dev` and the dev
branch.

## Ownership
- `e2e/**` (new workspace `@cirrus/e2e`), the root `package.json` (workspace entry and the `"e2e"` script),
  `turbo.json` only if the new workspace needs it, and `yarn.lock` (through `yarn` only)
- `packages/db/scripts/e2e-cleanup.ts` (new) and `packages/db/package.json` (its script)

The e2e workspace must not add a `test` script that runs Playwright, so root `yarn test` stays a unit-test run.
Do not download browsers or run `yarn e2e`: it needs a running dev server, `E2E_*` secrets and Chromium, so the
human runs it.

## Scope
1. **Workspace.** Add `e2e/` (`@cirrus/e2e`) with `@playwright/test`, Chromium only, and a `"e2e"` root script.
   - The config starts `yarn dev` (web on 5173, admin on 5174) through `webServer`, or reuses running servers.
2. **Test data.**
   - Every test uses contact emails like `e2e+<timestamp>@example.com`.
   - Global teardown deletes the rows with those emails, plus reviews named `E2E …`. Do this through a small
     script in `packages/db/scripts/e2e-cleanup.ts`.
   - The script refuses to run unless the host in `DATABASE_URL` matches `E2E_DB_HOST_ALLOW`, so it never runs
     against a database nobody allowed. It only ever deletes rows by their `e2e+` email or `E2E` name.
3. **Specs.**
   - **Checkout:** add 2 gear items, check out with hotel delivery, and see the `CT-` code.
   - **Planner:** choose a tour, set dates, add gear, fill in contact details, send, and see the `BK-` reference.
   - **Admin bookings:** sign in with `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`, find the booking, move it to
     Contacted, and add a note.
   - **Reviews:** submit a review on the web, approve it in the admin, and see it on the tour page. Bypass the
     CDN cache by calling the API directly in dev.
4. **Not in CI by default.** Document how to run it.

## Acceptance criteria
- [ ] `yarn e2e` passes twice in a row against the database, and leaves no `e2e+` rows behind.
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

After the run, by the human: `yarn workspace @cirrus/e2e playwright install chromium`, set `E2E_ADMIN_EMAIL`,
`E2E_ADMIN_PASSWORD` and `E2E_DB_HOST_ALLOW`, then `yarn e2e && yarn e2e`.

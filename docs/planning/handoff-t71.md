STATUS: DONE

# T71 verify: Playwright smoke tests (step 5 of 5)

Verifier ran every command itself and changed no source files. The only writes are this file. Nothing was committed. The memory graph was not used.

## Gate commands (all run by me from the repo root)

| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0, "Already up-to-date" |
| `yarn build` | exit 0 (5 tasks, turbo cache hit; the web chunk-size warning is old and not from T71) |
| `yarn check-types` | exit 0 (8 tasks, cached) |
| `yarn lint` | exit 0 (2 tasks, cached) |
| `yarn test` | exit 0. email 20, server 63, web 320, admin 338 passed (5 skipped), db 256. |
| `yarn workspace @cirrus/e2e check-types` | exit 0 (`tsc --noEmit` over the specs) |
| `yarn workspace @cirrus/e2e playwright test --list` | loads 5 tests: `setup` auth plus checkout, planner, admin-bookings and reviews specs |

Several results were cache hits. The code under test is the current work tree, because turbo keys on the inputs.

I did not run `yarn e2e`, the cleanup script, Chromium, or anything that reads env or `.env` files. The task says the human does that.

## Rubric

**1. Acceptance criteria**
- "Root build, check-types, lint, test pass": met, see above.
- "`yarn e2e` passes twice and leaves no `e2e+` rows": cannot be checked by an agent (needs a browser, secrets and the dev DB). The design supports it:
  - global setup and teardown both run `e2e:cleanup`;
  - the cleanup re-counts and exits 1 if any `e2e+` order or booking, or `E2E` review, remains;
  - every email comes from `e2eEmail()` (`e2e+<ts>-<rand>@example.com`), and review names from `e2eName()` (`E2E …`);
  - each run uses a random `x-forwarded-for` from 203.0.113.0/24, so the 3-reviews-per-hour limit does not block the second run (`e2e/env.ts`, `helpers.ts`).
- Scope item 1, workspace: `e2e` is in the root `workspaces`, root script `"e2e": "yarn workspace @cirrus/e2e playwright test"`. Chromium only, 1 worker, `retries: 0`. `webServer` runs `yarn dev` with `reuseExistingServer: true`. Global setup polls the admin port 5174.
- Scope item 2, data and cleanup: `packages/db/scripts/e2e-cleanup.ts` refuses unless the `DATABASE_URL` host is in `E2E_DB_HOST_ALLOW` (an unset variable also refuses). It deletes only `orders` and `bookings` with `contact_email LIKE 'e2e+%@example.com'`, and `reviews` by name `E2E %` or the same email pattern. It never prints the URL or driver errors, and it does not touch `rate_limits`. `--check` runs only the guard.
- Scope item 3, specs: all four exist and match the task.
  - Checkout: adds two gear items, hotel delivery, expects `CT-` in `#order-done-heading`.
  - Planner: tour, two dates, gear, contact, expects "Request sent" and `BK-`.
  - Admin bookings: creates its own booking through `POST /api/bookings`, marks it Contacted, adds a note, reloads and asserts both persisted.
  - Reviews: submit, approve only that review (never "Approve all 5-star"), poll `GET /api/reviews?tour=<slug>` directly, then check the tour page.
- Scope item 4: `e2e/README.md` covers prerequisites, env variables, the run command, cleanup, rate limits and an email warning.

**2. Contract.** No SDL change. The specs use existing API shapes (`/api/catalog` → `tours[].id` is the slug, `/api/bookings` payload, `/api/reviews?tour=`).

**3. Ownership and conventions**
- Changes in the T71 area:
  - root `package.json` (workspace entry and `e2e` script), `yarn.lock` (+99/-1 lines);
  - new `e2e/**`;
  - new `packages/db/scripts/e2e-cleanup.ts` and one script line in `packages/db/package.json`;
  - appended entries in `AUTONOMOUS-DECISIONS.md`.
- `turbo.json` unchanged.
- The e2e package has only a `check-types` script: no `test`, `build` or `lint`, so root `yarn test` stays a unit-test run.
- `e2e/.gitignore` ignores `test-results/`, `playwright-report/` and `.auth/`. The root `.gitignore` is not touched. `e2e/node_modules` and `e2e/.turbo` are ignored by the root file.
- `AUTONOMOUS-DECISIONS.md` has 7 T71 entries in the required format (`## question`, then Options/Chosen/Reason/Files).

**4. Selector spot-checks against app code**
- Admin bookings: `article[aria-label="Booking <code>"]` (`apps/admin/src/pages/Bookings.tsx:154`) and the status tablist.
- Reviews: the reviewer name is an `<h3>` (`ReviewsSection.tsx:52`), the dialog heading is "Write a review".
- Reviews API: `GET /api/reviews` accepts the `tour` query (`apps/web/server/routes/reviews.ts:48`).
- `reviews.email` column exists (`schema/reviews.ts:23`), so the cleanup's email match is valid. `yarn build` confirms the cleanup type-checks through the db package config.

**5. Diff review: findings (none blocking)**
1. Global setup runs the full cleanup, not `--check`. This is intentional and recorded in the decisions file. It also clears rows an aborted run left behind. The cost is that a run started in the middle of someone else's `e2e+` manual test would delete it, which is acceptable.
2. The cleanup guard only knows `packages/db/.env`. If the apps' `.env.local` files point at a different database, the specs write rows the cleanup never finds. This is documented in the README and decisions. The human must set all three files to the same database and check counts after the first run.
3. If `RESEND_API_KEY` is set in the apps' env files, a run sends real mail (to `@example.com` and to the staff `notifyEmails`). This is documented in the README.
4. The admin spec assumes its booking is on the first page of the New tab, and the reviews spec assumes its review is among the newest. This is fine for a small dev database and is stated under "Known limits" in the README.
5. The specs depend on label text and `#planner-*` ids. Copy changes in those forms will break them (documented).
6. Leftovers in the work tree: `e2e/playwright-report/` exists. It is git-ignored by `e2e/.gitignore`, so harmless. Possibly produced by `--list`.
7. Rate-limit header injection: the web specs add `x-forwarded-for` through a context route in `helpers.ts`. The direct API calls set it explicitly. The `before` GET in the reviews spec does not, but reads are not rate limited.

## What remains (human, as in the task)
1. `yarn workspace @cirrus/e2e playwright install chromium`
2. Set `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` and `E2E_DB_HOST_ALLOW` in the shell. Make `apps/web/.env.local`, `apps/admin/.env.local` and `packages/db/.env` point at the same dev database, with no `RESEND_API_KEY`.
3. `yarn e2e && yarn e2e`, then confirm no `e2e+` orders or bookings and no `E2E %` reviews remain.

## Pending graph writes (memory graph was unavailable)
- Create `Decision: Cirrus e2e smoke suite (@cirrus/e2e)` (check for a similar existing name first), with these observations:
  - `e2e/` workspace: Playwright, Chromium only, 1 worker. It has only a `check-types` script, so root test, build and lint skip it. Root `yarn e2e` runs it, and it is not in CI.
  - Config: `webServer` runs `yarn dev` and reuses running servers. `global-setup.ts` runs `e2e:cleanup` and then polls port 5174. `global-teardown.ts` runs `e2e:cleanup`.
  - `packages/db/scripts/e2e-cleanup.ts` has a host guard (`E2E_DB_HOST_ALLOW`), deletes by `e2e+%@example.com` and `E2E %`, and re-counts then exits 1 on leftovers. Never touches `rate_limits`.
  - Per-run random `x-forwarded-for` (203.0.113.x) avoids the review limit of 3 per hour. Admin sign-in once in the `setup` project, saved to `e2e/.auth/admin.json`.
  - Convention: the e2e specs use the `e2e+…@example.com` and `E2E …` shapes, because the cleanup depends on them.
  - Gotcha: the apps' `.env.local` and `packages/db/.env` must name the same database.
  - Gate: 2026-12-02 T71 verify DONE. The human run of `yarn e2e` twice is not yet done.
- Add the matching `confidence.jsonl` row at the same time (suggested conf: verified-by-reading plus gates, not run end to end).

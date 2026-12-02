# End-to-end smoke tests (`@cirrus/e2e`)

Playwright specs that drive the real web and admin apps in Chromium against `yarn dev` and the dev database.
They check the money paths and the staff paths end to end:

| Spec | What it checks |
|---|---|
| `checkout.spec.ts` | Add 2 gear items, check out with hotel delivery and card payment, see the `CT-XXXXXXXX` code. |
| `planner.spec.ts` | Pick a tour, set dates, add gear, fill in contact details, send, see the `BK-XXXXXXXX` reference. |
| `admin-bookings.spec.ts` | Sign in to the admin app, move a booking to Contacted, add a staff note, reload and see both saved. |
| `reviews.spec.ts` | Submit a review on a tour page, approve it in the admin app, see it on the tour page. |

**This suite is not part of CI and not part of root `yarn test`.** The workspace has no `test`, `build` or `lint`
script, so `yarn test`, `yarn build` and `yarn lint` skip it. `yarn check-types` type-checks the specs.

## Prerequisites

1. **Build once.** `yarn dev` runs the apps against the built `dist` of `@cirrus/db`, `@cirrus/email` and
   `@cirrus/server`.
   ```
   yarn install
   yarn build
   ```
2. **One database for everything.** Use the dev database, never production.
   - `apps/web/.env.local` and `apps/admin/.env.local` need `DATABASE_URL` (and the `BETTER_AUTH_*` values for admin).
     The dev servers write through these.
   - `packages/db/.env` needs `DATABASE_URL`. The cleanup script reads this one.
   - **All three must point at the same database.** The cleanup guard only knows `packages/db/.env`. If an app
     pointed elsewhere, the specs would write rows that the cleanup never finds.
3. **A dedicated staff account** for the suite, created with the admin app's `create-owner` script. It must be
   able to handle bookings and moderate reviews. An owner account can.
4. **A browser.** Chromium only, installed once:
   ```
   yarn workspace @cirrus/e2e playwright install chromium
   ```

## Environment variables

Set these in your shell (they are never read from a file by the suite, and never printed):

| Variable | Required | Meaning |
|---|---|---|
| `E2E_ADMIN_EMAIL` | yes | Email of the dedicated staff account. |
| `E2E_ADMIN_PASSWORD` | yes | Its password. |
| `E2E_DB_HOST_ALLOW` | yes | Host of the database the suite may write to, e.g. `ep-xxxx.neon.tech`. Comma separated for several, case-insensitive. Take it from the hostname part of `DATABASE_URL` (for Neon, with `-pooler` if the URL has it). |
| `E2E_WEB_URL` | no | Web app URL. Default `http://localhost:5173`. |
| `E2E_ADMIN_URL` | no | Admin app URL. Default `http://localhost:5174`. |

## Run

From the repo root:

```
yarn e2e
```

It should pass twice in a row and leave no `e2e+` rows behind:

```
yarn e2e && yarn e2e
```

Useful variants:

```
yarn e2e --headed                       # watch the browser
yarn e2e tests/checkout.spec.ts         # one spec (the sign-in setup runs first)
yarn workspace @cirrus/e2e playwright show-report   # open the last HTML report
```

The config starts `yarn dev` (web on 5173, admin on 5174) and waits for it, or reuses servers that are already
running. The first start can take a minute.

## Test data and cleanup

- Every contact email is `e2e+<timestamp>-<random>@example.com`. Reviewer names start with `E2E `.
- `packages/db/scripts/e2e-cleanup.ts` (`yarn workspace @cirrus/db e2e:cleanup`) runs before the specs (global
  setup) and after them (global teardown). It deletes only:
  - `orders` and `bookings` whose contact email matches `e2e+%@example.com` (order items go with their order),
  - `reviews` whose name starts with `E2E ` or whose email matches `e2e+%@example.com`.
- It refuses to run, with exit code 1, unless the host in `DATABASE_URL` is listed in `E2E_DB_HOST_ALLOW`.
  `--check` runs only that guard. It never prints the URL.
- After deleting, it counts again and exits 1 if any matching row is left, which fails the run.
- It never touches `rate_limits`, tours, gear, settings or staff.
- If a run is killed, the next run clears what it left.
- The review spec approves only its own review. It never uses "Approve all 5-star", which would publish real
  customers' reviews.

To check by hand after a run, look in the dev database for `contact_email like 'e2e+%'` in `orders` and
`bookings`, and `name like 'E2E %'` in `reviews`. All three should be empty.

## Rate limits

The public POST routes limit by client address (orders 5 per 10 minutes, bookings 5 per 10 minutes, reviews 3 per
hour). One run makes 1 order, 2 bookings and 1 review. The limiter reads the first `x-forwarded-for` entry, so each
run sends a random address from `203.0.113.0/24` (a documentation range) on its calls to the web API. That gives
every run a fresh bucket without touching the `rate_limits` table. The admin sign-in happens once per run and is
saved to `e2e/.auth/admin.json` (ignored by git), so Better Auth's own limit is not a problem.

## Email warning

Without `RESEND_API_KEY`, the email package only logs `[email:dev]` and sends nothing. **If the apps' env files do
set `RESEND_API_KEY` and `EMAIL_FROM`, the suite sends real mail:** to the `e2e+…@example.com` addresses (they
bounce) and to the staff notify list from the site settings (`notifyEmails`) for each order, booking and review.
Remove the key from the apps' `.env.local` before running, or tell the staff to expect it.

## Known limits

- The admin spec finds its booking in the first page of the New tab (newest first). It assumes a small list.
- The specs use the first published tour and the first suggested gear items, so a catalogue with no published tour
  or no gear fails them on purpose.
- The checkout and planner specs depend on label text and the `#planner-*` ids in the web app. A copy change in
  those forms needs the same change here.

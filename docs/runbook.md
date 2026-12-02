# Runbook

How to deploy, operate and recover Cirrus Tours. For first-time setup on a laptop, start with the
[`readme.md`](../readme.md). For architecture and conventions, see [`docs/planning/context.md`](planning/context.md).

Items marked **confirm in the dashboard** are settings in Vercel, Neon or Resend that this repo cannot show. They are
written as steps for the owner, not as verified facts.

**Current mode: pre-launch** (see [`decisions.md`](planning/decisions.md) → Mode). There is one Neon database, shared by
both apps and by every developer, and merging to `main` deploys production. There are no real customers yet. The
[launch checklist](#launch-checklist) ends the mode.

## Contents

1. [Deploying](#deploying)
2. [Database](#database)
3. [Rollback](#rollback)
4. [Accounts](#accounts)
5. [Settings and email](#settings-and-email)
6. [Backups](#backups)
7. [Health](#health)
8. [Secrets](#secrets)
9. [Launch checklist](#launch-checklist)
10. [Environment variables reference](#environment-variables-reference)

## Deploying

- **Two Vercel projects**, one per app:

  | Project | App | Production URL |
  |---|---|---|
  | `cirrus-tours` | `apps/web` | <https://cirrus-tours.vercel.app> |
  | `cirrus-tours-admin` | `apps/admin` | <https://cirrus-tours-admin.vercel.app> |

  Each project's **Root Directory** must be its app folder (`apps/web`, `apps/admin`). The repo only shows this
  indirectly, through the `vercel.json` in each folder. **Confirm in the dashboard** → Settings → General.
- **Build.** Each `vercel.json` sets `buildCommand` to `turbo run build`. Turbo builds `@cirrus/db`, `@cirrus/email`
  and `@cirrus/server` first (`dependsOn: ["^build"]`), then the app. An app must list every workspace package it
  imports in its own `package.json`, or turbo skips that package.
- **Region.** Functions are pinned to `sin1` (Singapore) in both `vercel.json` files, next to the Neon database in
  `aws-ap-southeast-1`.
- **One function per app.** `api/index.ts` is the only file under `api/`. `vercel.json` rewrites `/api/(.*)` to it and
  every other path to `/index.html` (the single-page app). Never add other files under `api/`: Vercel turns each one
  into its own function (see [`context.md`](planning/context.md) → API architecture).
- **Admin extras.** The admin `vercel.json` adds `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` on
  `/api/*`.
- **What deploys when.** Pre-launch, a push to `main` deploys production for both projects. Other branches and pull
  requests get Preview deployments, which share the same database. After launch, see the
  [launch checklist](#launch-checklist).
- **Skipping unchanged projects.** A change that touches only one app still triggers both projects. To skip the other,
  set **Settings → Git → Ignored Build Step** in each project to `npx turbo-ignore`, which exits early when neither the
  app nor its dependencies changed. **Confirm in the dashboard**: the repo does not set it today. If both apps change
  on every push anyway, leaving it off is fine.
- **Before pushing,** run `yarn build && yarn check-types && yarn lint && yarn test` from the repo root.

## Database

Neon Postgres, accessed through the Neon HTTP driver and Drizzle. Schema code lives in `packages/db/src/schema/`, SQL
migrations in `packages/db/drizzle/`.

### Migration workflow

1. Change the schema in `packages/db/src/schema/`.
2. Generate the migration:

   ```
   yarn workspace @cirrus/db db:generate --name <task-id>_<slug>
   ```

3. Review the generated SQL. Commit the `.sql` file together with `drizzle/meta/` (the journal and snapshot).
   Do not hand-edit generated SQL. For changes Drizzle cannot express (data fixes, backfills), generate an empty
   migration and write the SQL in it:

   ```
   yarn workspace @cirrus/db db:generate --custom --name <task-id>_<slug>
   ```

4. Apply it:

   ```
   yarn workspace @cirrus/db db:migrate
   ```

   This reads `packages/db/.env`. It runs every migration not yet applied, so it is a no-op when nothing is pending.

### Pre-launch vs launched

| | Pre-launch (now) | Launched |
|---|---|---|
| Databases | One, shared by everyone and by production | `main` (production), `dev` and `test` Neon branches |
| Who applies migrations | The developer applies their own while working, and re-runs `db:migrate` after the merge | A human applies them to **production** before promoting the deployment that needs them |
| Breaking changes | Allowed (drops, renames, non-null columns without defaults) | Not allowed: every migration must work with the code that is currently deployed |
| Seed | Run by the developer or orchestrator | Run by a human |

In launched mode the safe order for a breaking change is: ship a backward-compatible migration, deploy the code that
uses it, then ship a second migration that removes the old shape.

### Forward-only migrations

Never edit, reorder or delete a migration that has been applied anywhere. Drizzle records applied migrations by
journal entry, so rewriting history leaves databases that disagree with the files. To undo or correct a change, **fix
forward**: write a new migration that does the opposite or the correction.

Example: a column `tours.subtitle` was added by mistake. Do not delete `0007_…sql`. Instead:

1. Remove the column from `packages/db/src/schema/`.
2. `yarn workspace @cirrus/db db:generate --name Txx_drop_subtitle` produces `ALTER TABLE "tours" DROP COLUMN "subtitle"`.
3. Review, commit, `db:migrate`.

For a data fix, use `db:generate --custom` and write the `UPDATE` by hand. If a migration fails half-way on Neon
(the HTTP driver has no interactive transactions), inspect the database, then write a new migration that finishes or
repairs the change.

### Seeding the catalogue

The seed loads the 6 tours, their photos and itinerary days, and the 17 gear items.

```
yarn workspace @cirrus/db db:seed                  # inserts what is missing, never overwrites
yarn workspace @cirrus/db db:seed --expect-noop    # fails if it would insert anything (a check, not a change)
yarn workspace @cirrus/db db:seed --force --yes    # DANGER: overwrites existing tours and gear
```

- The plain seed is safe to run again. It skips rows that exist.
- `--force` overwrites tours and gear that staff may have edited in the admin app. Use it only on a database where that
  is acceptable, and never on production after launch. Without a terminal it refuses unless you also pass `--yes`.
- Pre-launch, the database is already seeded. `--expect-noop` is the quick way to confirm that.

### Cleaning up test data

Staff cannot delete orders or bookings in the admin app. `yarn workspace @cirrus/db e2e:cleanup` deletes only orders
and bookings whose contact email matches `e2e+%@example.com`, and reviews whose name starts with `E2E ` or whose email
matches. It refuses to run unless the host in `DATABASE_URL` is listed in `E2E_DB_HOST_ALLOW`, and it exits 1 if any
matching row is left. Details are in [`e2e/README.md`](../e2e/README.md).

## Rollback

**Code.** In Vercel → the project → Deployments, pick the last good production deployment → **Instant Rollback**
(**confirm in the dashboard** that it is available on your plan). It re-points the domain without a rebuild. Roll back
each project separately: the web and admin deployments are independent.

**Database.** Migrations are forward-only, so a code rollback does not undo the schema. Before rolling back, check
that the older code still works with the current schema:

- If the bad deploy shipped **no migration**, roll back freely.
- If it shipped a migration that only **added** things (a table, a nullable column), the old code usually still works.
  Roll back.
- If it shipped a migration that **renamed, dropped or made a column required**, the old code probably breaks against
  the new schema. Do not roll back: **fix forward** with a new commit (and a new migration if needed).

Pre-launch, a short broken window between a deploy and its migration is accepted. After launch it is not.

**After any rollback,** check `/api/health` on both apps (see [Health](#health)) and load one page of each app.

## Accounts

Staff sign in to the admin app with email and password (Better Auth). There is no public sign-up. Roles:

- **owner:** everything, including settings and staff accounts.
- **staff:** everything else. Staff can read settings but not change them.

### The first owner

Run once per database, from a machine with `packages/db/.env` (or `DATABASE_URL` in the environment) pointing at it:

```
yarn workspace @cirrus/admin create-owner --email owner@their-domain.com --name "Owner Name"
```

The script prints a random temporary password **once**. Hand it to the owner only. Do not paste it into a chat room,
a ticket, a commit or a file. The owner signs in and changes it straight away. Pre-launch, the first owner was created
this way on 2026-12-01 (gate H8).

Running `create-owner` for an email that already exists promotes that user to owner and keeps their password.
Add `--reset-password` to issue a new temporary password.

### Adding staff

An owner opens Admin → **Staff** and adds a person with a name, an email and a role. The app shows a temporary
password **once**. Give it to the person privately. They should change it after the first sign-in.

### Resetting a staff password by hand

There is no reset-by-email flow yet, and the Staff page has no reset button (`PATCH /api/admin/staff/:id` only changes
`role` and `disabled`). Until reset emails exist, an owner (with database access) does this:

1. Run `yarn workspace @cirrus/admin create-owner --email <staff email> --name "<their name>" --reset-password`.
   It prints a new temporary password. **This also makes the person an owner and re-enables a disabled account.**
2. **Immediately** open Admin → Staff and set their role back to **Staff** (and re-disable the account if it was
   disabled on purpose).
3. Only then hand the temporary password to the person.

The person is an owner only for the seconds between steps 1 and 2. Do not give them the password before step 2.

### Disabling and the last owner

- Disabling a user on the Staff page deletes all of their sessions, so they are signed out on their next request.
- The last active owner cannot be demoted or disabled (`409 LAST_OWNER`). Make a second owner first.
- To remove test accounts (such as `owner@example.com`) before launch, disable them on the Staff page. Deleting a
  user needs SQL on the database (delete the row from `user`; sessions and accounts cascade).

## Settings and email

### Site settings

Owners edit settings in Admin → **Settings**. Staff see them read-only. They live in the `site_settings` table, one
row per key, and take effect without a deploy. The public site reads the public ones through `GET /api/settings`
(cached for 5 minutes at the edge).

| Key | Public | Used by |
|---|---|---|
| `inquiryEmail` | yes | Contact address in the planner's trip brief and the chat page (web) |
| `whatsappNumber` | yes | WhatsApp link (digits only, 8–15) on the chat page |
| `messengerPage` | yes | Messenger link on the chat page |
| `notifyEmails` | no | Staff who get an email for each new order and booking (not reviews). 1–5 addresses. Once set it cannot be emptied |
| `bankTransferDetails` | no | Text added to the order confirmation email for bank-transfer payment |
| `adminUrl` | no | Base URL for the "open in admin" link in staff notification emails |
| `siteUrl` | no | The "view site" link on the admin Dashboard |

An empty text value means "not set". If `notifyEmails` is empty, no staff notification is sent. If `adminUrl` is empty,
the email has no admin link.

The `VITE_INQUIRY_EMAIL`, `VITE_WHATSAPP_NUMBER` and `VITE_MESSENGER_PAGE` variables on the web project are
**fallbacks only**, used when the matching setting is empty. They are public (shipped to the browser) and need a
rebuild to change.

### Email (Resend, gate H3)

1. Create a Resend account and **verify the sending domain** (add the DNS records Resend shows). **Confirm in the
   dashboard** that the domain shows as verified.
2. Create an API key.
3. Set `RESEND_API_KEY` and `EMAIL_FROM` (for example `Cirrus Tours <bookings@your-domain.com>`, on the verified
   domain) in the **web** Vercel project, then redeploy. Today only the web app sends mail (order and booking
   emails). Setting them on the admin project as well is harmless and keeps it ready if the admin starts sending
   (for example password-reset emails).

Behaviour to know:

- Without `RESEND_API_KEY`, nothing is sent. The email package logs one `[email:dev]` line instead. This is what local
  `yarn dev` does.
- With the key but no `EMAIL_FROM`, sending fails with an error that names the variable.
- Emails are sent **after** the response (Vercel `waitUntil`), so a failed send never fails the customer's request.
  Look in the Vercel function logs for send errors.
- The customer gets a confirmation. Staff get a notification only if `notifyEmails` is set. Reviews send no email.
- Test runs of `yarn e2e` send real mail if the key is set in the apps' env files (see `e2e/README.md`).

### Photo uploads (Vercel Blob, gate H4)

1. In Vercel → Storage, create a **Blob** store.
2. Connect it to `cirrus-tours-admin` (Production and Preview). The integration adds `BLOB_READ_WRITE_TOKEN`.
3. Redeploy the admin project.

Without the token, upload requests return `503 UPLOADS_NOT_CONFIGURED` and the editor shows that photos are not set up.
Local `yarn dev` needs the token in `apps/admin/.env.local` to test uploads.

## Backups

Decision D6: **option 1**. Rely on Neon's point-in-time restore for now, and revisit at launch.

- Neon keeps a history window that lets you restore the database to an earlier moment (Neon console → Branches →
  Restore). On the free plan that window is short. **Confirm the current length in the Neon console.**
- **Before launch, upgrade the Neon plan** so the window covers at least a few days, and decide again whether a
  scheduled `pg_dump` to private storage the owner controls is also needed.
- There is no `pg_dump` job today.
- **Customer data (names, emails, phone numbers) must never go into GitHub Actions artifacts or any public place.**
  Any dump must go to private storage that only the owner can read.

To restore: use Neon's restore feature to a point before the damage, preferably into a new branch first so you can
check it, then point `DATABASE_URL` at it (see [Secrets](#secrets)). Anything written after that point is lost.

## Health

`GET /api/health` exists on **both** apps:

```
curl -s https://cirrus-tours.vercel.app/api/health
curl -s https://cirrus-tours-admin.vercel.app/api/health
```

| Response | Meaning |
|---|---|
| `200 {"ok":true,"db":"ok"}` | The function runs and `select 1` reached the database. |
| `503 {"ok":false,"db":"unavailable"}` | The function runs but the database query failed. |
| HTML instead of JSON | The `/api` rewrite is not reaching the function. Check `vercel.json` and the deployment's functions list. |
| `404 {"error":{"code":"NOT_FOUND",…}}` for an unknown path | Normal: the router is working (the original path survives the rewrite, gate H2). |

**If `/api/health` returns 503**, in this order:

1. Check `DATABASE_URL` is set on that Vercel project (Settings → Environment Variables), for the right environment.
2. Check the Neon project is running and the Vercel–Neon integration is still connected to that project. The admin
   project once had no variables at all until the integration was connected to it.
3. Check whether the Neon role password was reset (see [Secrets](#secrets)) and the project still has the old value.
4. Read the real error in the Vercel function logs (Deployments → the deployment → Logs, or Observability). The
   response never contains it by design.

Related admin errors:

- `503 AUTH_NOT_CONFIGURED` from `/api/auth/*` or `/api/admin/*`: `BETTER_AUTH_SECRET` is missing or shorter than 32
  characters, or `BETTER_AUTH_URL` is missing in production. The function log names the variable, not its value.
- `503 UPLOADS_NOT_CONFIGURED`: `BLOB_READ_WRITE_TOKEN` is missing (see [Photo uploads](#photo-uploads-vercel-blob-gate-h4)).
- `500 INTERNAL_ERROR`: an unexpected error. The message is generic. The stack is in the function log.
- `429` from the public POST routes: the rate limit (orders and bookings 5 per 10 minutes, reviews 3 per hour, per
  client address).

## Secrets

Where they live:

- **Deployed:** Vercel → the project → Settings → Environment Variables. Set them for **Production** and, if previews
  need them, **Preview**.
- **Local:** `apps/web/.env.local`, `apps/admin/.env.local` and `packages/db/.env`. All are git-ignored. Never commit,
  print or paste a secret into a chat, a ticket, a log or a pull request.
- **Never** give a secret a `VITE_` prefix. Vite ships every `VITE_*` variable to the browser.

| Secret | Where it is set | How to rotate |
|---|---|---|
| `DATABASE_URL` | Both Vercel projects (the Neon integration adds it) and the three local files | 1. In the Neon console, reset the password of the database role. 2. The Vercel–Neon integration should update the variable in both projects (**confirm in the dashboard**; if it does not, paste the new pooled connection string in by hand). 3. **Redeploy both projects** (variables apply to new deployments only). 4. Update `packages/db/.env`, `apps/web/.env.local`, `apps/admin/.env.local`. 5. Check `/api/health` on both apps. Until step 3 finishes, both apps return 503. |
| `BETTER_AUTH_SECRET` | Admin project only | Generate with `openssl rand -base64 32` (32 characters minimum). Set it in the admin project and redeploy. **This signs everyone out**: every session cookie becomes invalid, and staff sign in again. Passwords are not affected. |
| `RESEND_API_KEY` | Web project (and admin, if you set it there) | Create a new key in Resend, set it in every project that has the old one, redeploy, trigger a test email (a test booking), then delete the old key in Resend. |
| `RATE_LIMIT_SALT` | Web project (needed). The admin project does not use the rate limiter yet | Set any long random string (for example `openssl rand -base64 32`). Rotating it resets all rate-limit counters, which is harmless. It only protects the hashed client addresses stored in the `rate_limits` table. |
| `BLOB_READ_WRITE_TOKEN` | Admin project (added by the Blob integration) | Rotate it in Vercel → Storage → the Blob store, then redeploy the admin project. |
| `E2E_ADMIN_PASSWORD` | Your shell only | The password of the e2e staff account. Rotate it as described in [Accounts](#resetting-a-staff-password-by-hand). Never store it in a file. |

After rotating anything, check `/api/health` on both apps, and sign in to the admin app.

## Launch checklist

Complete these before the first real customer. Then change **Mode** in
[`decisions.md`](planning/decisions.md) to `launched`.

- [ ] **Vercel Pro (H7).** Hobby is non-commercial only. Move both projects to Pro.
- [ ] **Neon plan.** Upgrade so the point-in-time restore window is long enough (see [Backups](#backups)).
- [ ] **Email domain verified (H3).** Resend shows the domain as verified, `RESEND_API_KEY` and `EMAIL_FROM` are set in
      the web project, and a test email arrives (and is not in spam).
- [ ] **Blob store (H4)** connected to the admin project, and a photo upload works.
- [ ] **Secrets set in production:** `BETTER_AUTH_SECRET` (32+ characters), `BETTER_AUTH_URL` (the admin production
      URL, not localhost), `RATE_LIMIT_SALT` on the web project.
- [ ] **Settings filled in** (Admin → Settings): `inquiryEmail`, `whatsappNumber`, `messengerPage`, `notifyEmails`,
      `bankTransferDetails`, `adminUrl`, `siteUrl`.
- [ ] **A test order and a test booking on production.** Use contact emails of the form `e2e+<anything>@example.com` so
      the cleanup can find them. Check the customer and staff emails and that both show up in the admin app. **Then
      delete them**, because the admin app cannot delete orders or bookings. Run
      `E2E_DB_HOST_ALLOW=<production database host> yarn workspace @cirrus/db e2e:cleanup` from a machine whose
      `packages/db/.env` points at production. Also delete any test review.
- [ ] **H1: create the Neon `dev` and `test` branches.** Point `packages/db/.env`, `apps/*/.env.local` at `dev` and set
      `DATABASE_URL_TEST` to `test`. From then on, developers no longer hold the production connection string.
- [ ] **Migrations from now on are applied by a human** to production, before promoting the deployment, and must be
      backward compatible (see [Database](#database)).
- [ ] **Clean up test data:** test orders, bookings and reviews, and test staff accounts (such as `owner@example.com`
      and the e2e account) are removed from production.
- [ ] **The owner rotates the password** created in H8 (the first owner signs in and changes it).
- [ ] **`/api/health` returns 200** on both apps, and sign-in works on the admin app.
- [ ] Mode changed to `launched` in `decisions.md`.

## Environment variables reference

Every variable the code reads. "Project" says where it must be set when deployed; "local" files are
`apps/web/.env.local`, `apps/admin/.env.local` and `packages/db/.env`.

| Name | Required | Where it is set | Used for |
|---|---|---|---|
| `DATABASE_URL` | **yes** | Both Vercel projects (Neon integration); all three local files | Neon Postgres connection string, pooled host. Server-only. Pre-launch it is also the production database |
| `DATABASE_URL_TEST` | no | Local only, after launch (H1) | Separate Neon branch for DB tests. When set, tests copy it to `DATABASE_URL`. Unset pre-launch |
| `BETTER_AUTH_SECRET` | **yes** (admin) | Admin project; `apps/admin/.env.local` | Signs admin sessions. 32 characters minimum |
| `BETTER_AUTH_URL` | **yes** in production (admin) | Admin project (production admin URL); `apps/admin/.env.local` (`http://localhost:5174`) | Base URL Better Auth uses for cookies and redirects |
| `RESEND_API_KEY` | for real email | Web project (admin optional) | Resend API key. Unset: emails are logged as `[email:dev]` and not sent |
| `EMAIL_FROM` | with `RESEND_API_KEY` | Web project (admin optional) | Sender address on the verified Resend domain |
| `BLOB_READ_WRITE_TOKEN` | for uploads (admin) | Admin project (Blob integration) | Photo uploads. Unset: `503 UPLOADS_NOT_CONFIGURED` |
| `RATE_LIMIT_SALT` | web: yes; admin: not used yet | Web project | Salt for hashed client addresses in the rate limiter (public POST routes). Unset: it still limits, with an empty salt, and logs one warning |
| `VITE_INQUIRY_EMAIL` | no | Web project (build time) | Fallback for the `inquiryEmail` setting. Public |
| `VITE_WHATSAPP_NUMBER` | no | Web project (build time) | Fallback for the `whatsappNumber` setting. Public |
| `VITE_MESSENGER_PAGE` | no | Web project (build time) | Fallback for the `messengerPage` setting. Public |
| `E2E_ADMIN_EMAIL` | for `yarn e2e` | Your shell | Email of the staff account the Playwright suite signs in with |
| `E2E_ADMIN_PASSWORD` | for `yarn e2e` | Your shell | Its password |
| `E2E_DB_HOST_ALLOW` | for `yarn e2e` and `e2e:cleanup` | Your shell | Database host(s) the cleanup may delete from. Comma separated. Unset: the cleanup refuses |
| `E2E_WEB_URL` | no | Your shell | Web URL for the suite. Default `http://localhost:5173` |
| `E2E_ADMIN_URL` | no | Your shell | Admin URL for the suite. Default `http://localhost:5174` |
| `E2E_FORWARDED_FOR` | no | Set by the suite | Random `x-forwarded-for` address per run (203.0.113.0/24) so each run gets a fresh rate-limit bucket. Do not set it by hand |
| `NODE_ENV` | no | Set by Vercel and the tools | `production` makes the admin require `BETTER_AUTH_URL`. `test` is set by Vitest |
| `CI` | no | Set by CI systems | Read by the Playwright config |

The variables above that are not secrets are the three `VITE_*` ones and `NODE_ENV`, `CI`. Everything else is secret
or environment-specific: see [Secrets](#secrets).

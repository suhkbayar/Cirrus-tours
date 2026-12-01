# Decisions and human gates

**Orchestrator rule.** A task that lists a `D*` or `H*` id in `gates` must not start until that entry here is
`resolved`. A human may resolve a `D*` by accepting the recommendation; record who resolved it, when, and the
choice, in this file, in the same PR as the first task it unblocks.

## Mode: pre-launch · resolved 2026-11-28 by the project owner

The site has no real users or customer data yet, so the plan runs in **pre-launch mode**:

- **One database.** Agents use the single Neon database that `DATABASE_URL` in `packages/db/.env` already points
  at. It is also what production uses. There are no dev or test branches. Wherever a task says "the database",
  it means this one.
- **Migrations and seed.** The executor applies its own migration while working, to test it. On merge, the
  orchestrator runs `db:migrate` (H5) and the seed (H6) itself. No human step is needed.
- **Breaking changes are allowed.** Renames, drops and non-null columns without defaults are fine. A short broken
  window between deploy and migrate does not matter.
- **Abandoned schema tasks.** If a task holding `db-schema` is abandoned after applying its migration, the
  orchestrator reverts it with a follow-up migration. Rows created by tests or manual checks may be deleted
  freely.
- **Merging deploys to production.** That is fine, because nobody is using the site.

**Launch switch.** Before the first real customer, the orchestrator stops and asks the human to complete these,
then marks the mode `launched` here:

1. **H1:** create the dev and test branches. Point agents at `dev` and tests at `DATABASE_URL_TEST`. Agents no
   longer hold the production connection string.
2. **Migrations:** from then on, they are applied to production by the human after merge (H5, launched rules), and
   must be backward compatible with the deployed code.
3. **Clean-up:** delete test orders, bookings, reviews and test staff accounts (such as `owner@example.com`) from production.
4. **Accounts and access:** H7 (Vercel Pro), H3 (email domain), and the owner rotates the password created in H8.

## Open decisions

### D1 — Admin authentication · status: resolved → Better Auth · blocks T05

Staff log in to the admin. The site has a handful of staff accounts, and there are no customer accounts.

| Option | Notes |
|---|---|
| **Better Auth + Drizzle adapter** (recommended) | Open source, runs inside our admin function, and stores users and sessions in our Neon database. Email + password, cookie sessions, no extra vendor or cost. |
| Neon Auth | Managed by Neon on the same database. It was switched off during setup, and would need turning on in the Neon console. |
| Clerk | Hosted UI and the least code, but adds a vendor whose free tier has commercial-use conditions to check. |

Recommendation: Better Auth, with email + password, public sign-up disabled, and owners inviting staff.
Roles are `owner` (everything, including settings and staff) and `staff` (everything else).

### D2 — Transactional email provider · status: resolved → Resend · blocks T06 (sending needs H3)

Recommendation: Resend. It has a small API, works from serverless functions, and has a free tier suited to a small
agency; confirm current limits on resend.com. Alternative: Postmark.

### D3 — Photo storage · status: resolved → Vercel Blob · blocks T43

Recommendation: Vercel Blob. It is native to the Vercel projects and supports direct client uploads, so large
photos do not pass through a function. Alternative: Cloudflare R2.

### D4 — Online payment · status: deferred (not in this plan)

Card and QPay need a merchant agreement and a provider choice. Until then, orders and bookings are requests:
staff confirm availability and send payment details by email. Bank transfer details come from site settings (T07).

### D5 — Bilingual content scope · status: resolved → EN required + MN optional; public site EN only · blocks T10

Recommendation: store EN (required) and MN (optional) for admin-edited content. The public site and public APIs
stay English-only. A Mongolian public site would be a separate plan.

### D6 — Database backups · status: resolved → option 1, revisit at launch · blocks T72

The Neon free plan offers only a short point-in-time restore window. Options:

1. Accept that window for now and upgrade Neon before launch.
2. A scheduled `pg_dump` to private storage the owner controls.

Customer data (names, emails, phone numbers) must not be stored in GitHub Actions artifacts or any public place.
Recommendation: option 1, and revisit at launch.

## Human gates

### H1 — Neon dev and test branches · deferred to the launch switch

**Not needed in pre-launch mode.** At the launch switch, in the Neon console, create two branches from `main`:
`dev` and `test`. Then:

1. Put the `dev` pooled connection string in `packages/db/.env` as `DATABASE_URL`, and in `apps/web/.env.local` and
   `apps/admin/.env.local`.
2. Put the `test` connection string in `packages/db/.env` as `DATABASE_URL_TEST`.

### H2 — The API runs on Vercel · after T02 and T03 merge · blocks T05 and T12 · status: resolved 2026-11-28

1. **Web.** Once the production deployment finishes, the orchestrator itself runs
   `curl <web URL>/api/health` (URL in context.md → Infrastructure) and expects `{"ok":true,"db":"ok"}`.
2. **Admin.** The orchestrator runs the same check against the admin URL. The admin production domain is public
   (no Deployment Protection), so no browser is needed.
3. **If either returns the SPA's HTML instead of JSON,** the rewrite or the path handling in T02 needs fixing
   before anything else.

**Checked 2026-11-28 after PR #2 (`12c152d`):**

| Check | Web | Admin |
|---|---|---|
| `/api/health` | 200 `{"ok":true,"db":"ok"}` | 503 `{"ok":false,"db":"unavailable"}`, then 200 `{"ok":true,"db":"ok"}` after the fix |
| `/api/nope` | 404 JSON `NOT_FOUND` | 404 JSON `NOT_FOUND` |
| `/api/admin/x` | n/a | 503 `AUTH_NOT_CONFIGURED` |
| SPA route | 200 HTML | 200 HTML |

Rewrites and path handling work in both apps, so the original path reaches the router.

**Admin fix (2026-11-28):**
- **Cause:** `cirrus-tours-admin` had no environment variables at all.
- **Fix:**
  - The owner connected the Neon database `neon-lime-branch` to it through Vercel → Storage, for Preview and
    Production. It is the same database that `cirrus-tours` uses.
  - The owner then redeployed.
- **Result:** after the redeploy, admin `/api/health` returned 200 `{"ok":true,"db":"ok"}`.

### H3 — Email sending · needed before T23 and T33 can send real mail

1. Create a Resend account and verify the sending domain (DNS records).
2. Set `RESEND_API_KEY` and `EMAIL_FROM` in both Vercel projects.

### H4 — Vercel Blob store · needed before T43 is deployed

Create a Blob store in Vercel → Storage and connect it to `cirrus-tours-admin`. The integration adds
`BLOB_READ_WRITE_TOKEN`.

### H5 — Apply migrations · after every merged task that adds a migration

- **Pre-launch (current):** the orchestrator runs `yarn workspace @cirrus/db db:migrate` right after the merge, and
  records the migration name in the task's status row.
- **Launched:** the human runs it against production before promoting the deployment that needs it.

### H6 — Catalogue seed · after T11 is merged

Run `yarn workspace @cirrus/db db:seed` once.

- **Pre-launch (current):** the orchestrator runs it.
- **Launched:** the human runs it.

### H7 — Vercel Pro · before public launch

Vercel Hobby is for non-commercial use, so both projects move to Pro before the site takes real orders.

### H8 — First owner account · after T05 is deployed · status: resolved 2026-12-01

The orchestrator asks the human for the owner's name and email, then runs the T05 bootstrap script once. It hands
the temporary password to the human only, and does not write it to any file, commit or PR. The owner signs in and
changes the password.

## Resolved

| Id | Choice | Resolved by | Date |
|---|---|---|---|
| Mode | Pre-launch: one database, merges go straight to production | project owner | 2026-11-28 |
| D1 | Better Auth: email + password, sign-up disabled, roles `owner` / `staff` | project owner (accepted recommendation) | 2026-11-28 |
| D2 | Resend | project owner (accepted recommendation) | 2026-11-28 |
| D3 | Vercel Blob | project owner (accepted recommendation) | 2026-11-28 |
| D5 | Store EN (required) and MN (optional); public site and APIs English-only | project owner (accepted recommendation) | 2026-11-28 |
| D6 | Rely on Neon's point-in-time restore for now; revisit before launch | project owner (accepted recommendation) | 2026-11-28 |
| H2 | Both APIs run on Vercel and reach the database (admin after its Neon connection was added) | orchestrator check, owner fixed the admin env | 2026-11-28 |
| H2 (auth) | `/api/auth/*`, `/api/catalog`, `/api/tours/:slug`, `/api/settings` keep their path on Vercel; admin `BETTER_AUTH_*` set for Production | curl checks after commit `f880178`, owner set the variables | 2026-12-01 |
| H8 | First owner created with `create-owner` against the pre-launch DB; temporary password handed to the owner only | owner + Claude | 2026-12-01 |

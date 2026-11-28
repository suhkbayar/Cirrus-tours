---
id: T05
title: Admin authentication and roles
phase: 0-foundation
depends_on: [T03, T04]
gates: [D1, H2]
locks: [db-schema]
executor: claude
size: L
---
# T05 — Admin auth

## Goal
Only signed-in staff can use the admin app and every `/api/admin/*` route. Roles are `owner` and `staff`.

D1 is resolved: **Better Auth** with email + password, sign-up disabled, and roles `owner` / `staff`.

## Ownership
- `packages/db/src/schema/auth.ts` (new) and `packages/db/src/schema/index.ts` (one export line): the schema
  allowlist for this session
- `apps/admin/api/**`, `apps/admin/src/**`, `apps/admin/scripts/**` (new), `apps/admin/package.json`,
  `apps/admin/vite.config.ts`, `apps/admin/tsconfig.json`, `apps/admin/eslint.config.js`
- `yarn.lock` (through `yarn workspace @cirrus/admin add …` only)

`apps/admin/.env.example` already lists `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. Do not touch any `.env*` file.

## Migrations and the database
After your track, and before every verify pass, the orchestrator runs:

```
yarn workspace @cirrus/db db:generate --name T05_auth
yarn workspace @cirrus/db db:migrate
```

- You write only the Drizzle schema for Better Auth's tables in `schema/auth.ts`:
  - Use the core tables (`user`, `session`, `account`, `verification`) for the installed `better-auth` version.
    Read its types in `node_modules`.
  - Add the `role` and `banned` fields if you use the admin plugin.
  - Add the `rateLimit` table for database rate-limit storage.
- Do not run `db:generate`, `db:migrate`, `drizzle-kit`, or `@better-auth/cli migrate`.
- Never write under `packages/db/drizzle/`, and do not list it in your plan.
- The DB tests run against the single pre-launch database (decisions.md → Mode). Users they create use
  `e2e+<random>@example.com` emails and are deleted afterwards, with their sessions and accounts.
- Tests set `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` to fixed test values in the test setup. They never read
  `.env` files.

## Scope
1. **Auth instance.** Add `better-auth` to the admin app and create `apps/admin/api/auth.ts`.
   - Use the Drizzle adapter on `getDb()`.
   - Enable `emailAndPassword` with `disableSignUp: true`.
   - Use secure cookie sessions. Both the SPA and the API are on the same origin, so no CORS is needed.
   - Add the admin plugin, or a `role` additional field defaulting to `staff`.
   - Turn on the built-in rate limiting for sign-in, with database storage.
2. **Schema.** Write the auth tables in `packages/db/src/schema/auth.ts` (see above). The orchestrator generates
   migration `<n>_T05_auth` from it.
3. **Routes.**
   - Mount the auth handler at `/api/auth/*` in `publicRoutes`.
   - Replace T03's `AUTH_NOT_CONFIGURED` stub with `router.use('/api/admin', requireSession)`. It returns
     `401 UNAUTHENTICATED` when there is no valid session.
   - Add `requireOwner` for owner-only routes. It returns `403 FORBIDDEN` for staff.
   - Expose the user as `context.user` (`{ id, name, email, role }`), so handlers can record who did what.
4. **Staff management** (owner only):
   - `GET /api/admin/staff`
   - `POST /api/admin/staff { name, email, role }`. It creates the user with a random temporary password and
     returns it **once** in the response.
   - `PATCH /api/admin/staff/:id { role?, disabled? }`.
   - An owner cannot demote or disable the last active owner.
5. **Owner bootstrap script.**
   - `yarn workspace @cirrus/admin create-owner --email <e> --name <n>` (`apps/admin/scripts/create-owner.ts`, run
     with `tsx`) creates an owner, or promotes an existing user, and prints a temporary password.
   - Put the logic in an exported function, and test it with a DB test that deletes its user afterwards.
   - **Never run the script itself.** It writes a real account to the database and prints a password. The human
     runs it for gate H8.
6. **Admin SPA.**
   - Add a `/login` page (email, password, error states).
   - Add a session gate around the layout. While the session check is pending, show a neutral loader; when there
     is no session, redirect to `/login?next=…`.
   - At the bottom of the sidebar, show the user's name, their role and a Sign out button, matching the mock-up's
     "Oyuna B. · Owner".
   - Add a minimal "Staff" page, visible to owners only: list, add, change role, disable.
7. **Environment.** `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` are already documented in `apps/admin/.env.example`.
   Fail fast with a clear error when the secret is missing in production. Until it is set, `/api/admin/*` and
   `/api/auth/*` return `503 AUTH_NOT_CONFIGURED`, never a 500 or a stack trace.

## Out of scope
- Password reset by email. That needs T06, so add it as a follow-up note in the handoff.
- Social login.
- Running `create-owner`, starting a dev server, or calling a URL. Those are human checks.

## Acceptance criteria
- [ ] Without a session: `GET /api/admin/<anything>` returns 401, and the SPA redirects to `/login`.
- [ ] A staff user gets 403 on owner-only routes. An owner gets through.
- [ ] Sign-up through the auth API is rejected.
- [ ] Sign-in is rate limited: repeated bad passwords lead to 429.
- [ ] The last owner cannot be demoted or disabled.
- [ ] Tests cover `requireSession`, `requireOwner` and the last-owner rule, against the database.
- [ ] Root `build`, `check-types`, `lint` and `test` pass. The orchestrator's migration applies cleanly.

Human checks after the run (not part of the gate):
- On `yarn dev`: sign in, sign out, and confirm that a staff user cannot open Staff.
- After merge: set `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` in the `cirrus-tours-admin` Vercel project, then
  run gate H8 (first owner).

## Verification
The orchestrator runs the migration steps above first. Then each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

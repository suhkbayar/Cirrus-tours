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

This spec assumes **Better Auth**, the recommendation in D1. If D1 resolves differently, the orchestrator rewrites
the Scope section before dispatching this task.

## Scope
1. **Auth instance.** Add `better-auth` to the admin app and create `apps/admin/api/auth.ts`.
   - Use the Drizzle adapter on `getDb()`.
   - Enable `emailAndPassword` with `disableSignUp: true`.
   - Use secure cookie sessions. Both the SPA and the API are on the same origin, so no CORS is needed.
   - Add the admin plugin, or a `role` additional field defaulting to `staff`.
   - Turn on the built-in rate limiting for sign-in, with database storage.
2. **Schema.** Generate the auth tables into `packages/db/src/schema/auth.ts`, then generate migration
   `<n>_T05_auth`.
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
5. **Owner bootstrap script.** `yarn workspace @cirrus/admin create-owner --email <e> --name <n>` creates an
   owner, or promotes an existing user, and prints a temporary password. This is gate H8 in production.
6. **Admin SPA.**
   - Add a `/login` page (email, password, error states).
   - Add a session gate around the layout. While the session check is pending, show a neutral loader; when there
     is no session, redirect to `/login?next=…`.
   - At the bottom of the sidebar, show the user's name, their role and a Sign out button, matching the mock-up's
     "Oyuna B. · Owner".
   - Add a minimal "Staff" page, visible to owners only: list, add, change role, disable.
7. **Environment.** Document the provider's variables in `apps/admin/.env.example`. For Better Auth these are
   `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. Fail fast with a clear startup error when the secret is missing in
   production.

## Out of scope
Password reset by email. That needs T06, so add it as a follow-up note. No social login.

## Acceptance criteria
- [ ] Without a session: `GET /api/admin/<anything>` returns 401, and the SPA redirects to `/login`.
- [ ] A staff user gets 403 on owner-only routes. An owner gets through.
- [ ] Sign-up through the auth API is rejected.
- [ ] Sign-in is rate limited: repeated bad passwords lead to 429.
- [ ] The last owner cannot be demoted or disabled.
- [ ] Tests cover `requireSession`, `requireOwner` and the last-owner rule, against the database.
- [ ] Root `build`, `check-types`, `lint` and `test` pass. The migration is applied to the database.

## Verify
```
yarn workspace @cirrus/db db:migrate
yarn workspace @cirrus/admin create-owner --email owner@example.com --name "Test Owner"  
yarn build && yarn check-types && yarn lint && yarn test
```
Then, manually on `yarn dev`: sign in, sign out, and confirm that a staff user cannot open Staff.
After merge: gates H5 (migration) and H8 (first owner).

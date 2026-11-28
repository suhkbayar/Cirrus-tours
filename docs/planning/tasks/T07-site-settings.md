---
id: T07
title: Site settings — table, public and admin APIs, admin page, web wiring
phase: 0-foundation
depends_on: [T02, T05]
gates: []
locks: [db-schema]
executor: claude
size: M
---
# T07 — Site settings

## Goal
Staff can edit contact details and payment instructions in the admin, without a redeploy. Today they are `VITE_*`
build-time variables.

## Ownership
- `packages/db/src/schema/settings.ts` (new) and `packages/db/src/schema/index.ts` (one export line): the schema
  allowlist for this session
- `packages/db/src/settings.ts`, `packages/db/src/settings.test.ts`, `packages/db/src/index.ts`,
  `packages/db/src/types.ts`
- `apps/web/api/routes/**`, `apps/web/src/**`
- `apps/admin/api/routes/**`, `apps/admin/src/**`

## Migrations and the database
After your track, and before every verify pass, the orchestrator runs:

```
yarn workspace @cirrus/db db:generate --name T07_settings
yarn workspace @cirrus/db db:migrate
```

- Do not run them yourself. Never write under `packages/db/drizzle/`, and do not list it in your plan.
- DB tests use keys and values they restore afterwards. They never leave a changed setting behind. Real
  settings may already exist.

## Scope
1. **Schema.** Add `site_settings` in `src/schema/settings.ts`:
   - `key text primary key`, `value jsonb not null`, `updated_at timestamptz`, `updated_by text`.
   - The orchestrator generates migration `<n>_T07_settings` from it.
2. **Typed settings.** Define them in `packages/db/src/settings.ts` with a zod schema per key:

   | Key | Type | Public |
   |---|---|---|
   | `inquiryEmail` | email | yes |
   | `whatsappNumber` | digits, 8–15 | yes |
   | `messengerPage` | string | yes |
   | `notifyEmails` | email[], 1–5 | no |
   | `bankTransferDetails` | multiline text ≤ 1000 | no |
   | `adminUrl` | url | no |
   | `siteUrl` | url | no |

   Export `getSettings()`, which returns all keys with defaults filled in, `getPublicSettings()` and
   `updateSettings(partial, userId)`.
3. **APIs.**
   - Web: `GET /api/settings` returns the public keys only, with `Cache-Control: public, s-maxage=300,
     stale-while-revalidate=3600`.
   - Admin: `GET /api/admin/settings` returns all keys.
   - Admin: `PUT /api/admin/settings` is owner-only and validates each key.
4. **Admin page.** The Settings page follows the mock-up's Settings section: a field list with hints, "Save
   settings", and a toast on success. Add "Settings" to the sidebar. If T05's Staff page exists, link it from here.
5. **Web wiring.**
   - Add `useSiteSettings()`, which fetches `/api/settings` once per page load and is cached in memory.
   - `Chat.tsx` (WhatsApp and Messenger links) and `Planner.tsx` (the mailto) read from it. They fall back to the
     current `VITE_*` values while loading or on error, so nothing breaks offline.
6. Write tests: validation per key, the public subset leaks no private keys, and a non-owner `PUT` returns 403.

## Out of scope
- Removing the `VITE_*` variables. They stay as fallbacks.
- Starting a dev server or calling a URL.

## Acceptance criteria
- [ ] `GET /api/settings` never contains `notifyEmails`, `bankTransferDetails`, `adminUrl` or `siteUrl`. A test
      checks this.
- [ ] A staff (non-owner) `PUT /api/admin/settings` returns 403, and an invalid value returns 422 with `fields`.
- [ ] Root `build`, `check-types`, `lint` and `test` pass. The orchestrator's migration applies cleanly.

Human check after the run (not part of the gate):
- Changing `whatsappNumber` in the admin changes the chat button target on the web within the cache window.

## Verification
The orchestrator runs the migration steps above first. Then each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

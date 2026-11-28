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

## Scope
1. **Schema.** Add `site_settings` in `src/schema/settings.ts`:
   - `key text primary key`, `value jsonb not null`, `updated_at timestamptz`, `updated_by text`.
   - Migration `<n>_T07_settings`.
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

## Acceptance criteria
- [ ] Changing `whatsappNumber` in the admin changes the chat button target on the web within the cache window.
- [ ] `GET /api/settings` never contains `notifyEmails`, `bankTransferDetails` or `adminUrl`.
- [ ] Root `build`, `check-types`, `lint` and `test` pass. The migration is applied to the database.

## Verify
```
yarn workspace @cirrus/db db:migrate
yarn build && yarn check-types && yarn lint && yarn test
```
After merge: gate H5.

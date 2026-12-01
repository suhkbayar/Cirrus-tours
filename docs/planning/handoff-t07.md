STATUS: DONE

# T07 verify: site settings (step 5, second pass, commands run)

This time I ran the gate commands myself. I changed no source file. The orchestrator's `db:generate` and `db:migrate` were not run by me. `0003_T07_settings.sql` is in the work tree and the DB tests ran against a migrated database.

## Commands (all exit 0)

| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | success, already up to date |
| `yarn build` | 5/5 tasks (FULL TURBO cache hit) |
| `yarn check-types` | 7/7 tasks (cache hit) |
| `yarn lint` | 2/2 tasks (cache hit) |
| `yarn test` | 7/7 tasks (cache hit) |
| `yarn workspace @cirrus/db test` | fresh: 4 files, 88 tests pass (includes the settings DB tests) |
| `yarn workspace @cirrus/admin test` | fresh: 10 files, 74 tests pass (includes the real-session staff test) |
| `yarn workspace @cirrus/web test` | fresh: 7 files, 28 tests pass |

The root runs were cache hits, so they did not re-run the code. The three workspace runs were fresh. The cache keys include the source, so the hits cover the current tree.

## Acceptance criteria

1. **`GET /api/settings` never contains `notifyEmails`, `bankTransferDetails`, `adminUrl` or `siteUrl`. Met.**
   - `apps/web/api/routes/settings.ts` returns `toPublicSettings(await getSettings())`. `toPublicSettings` (`packages/db/src/settings.ts` lines 88-92) copies only `PUBLIC_SETTING_KEYS` (`inquiryEmail`, `whatsappNumber`, `messengerPage`), so a new private key cannot leak.
   - `apps/web/api/routes/settings.test.ts` ("never contains ... by name or by value") checks it. `packages/db/src/settings.test.ts` repeats the check on `toPublicSettings` and, with a DB, on `getPublicSettings`.
   - The route is registered in `apps/web/api/routes/index.ts`. The cache header is `public, s-maxage=300, stale-while-revalidate=3600`, and a test checks it.
2. **Staff `PUT /api/admin/settings` returns 403. Met.**
   - `apps/admin/api/routes/settings.ts` calls `requireOwner` before `readJson`. The stubbed test shows 403 even for an invalid body, with no write. `settings.session.test.ts` does the same with a real staff session.
3. **An invalid value returns 422 with `fields`. Met.**
   - `settings.test.ts` has a parametrised invalid case per key, a multi-field case (`inquiryEmail` and `whatsappNumber` both named in `fields`), an unknown key and an empty object. Each gives 422.
4. **Root `build`, `check-types`, `lint` and `test` pass. Met** (table above). The migration `0003_T07_settings.sql` has the 4 columns, types and primary key of `schema/settings.ts` (`key` text PK, `value` jsonb not null, `updated_at` timestamptz default now not null, `updated_by` text). The DB tests ran against it.

## Scope and contract

- **Schema:** `schema/settings.ts` plus one export line in `schema/index.ts`. Met.
- **Typed settings:** one zod schema per key in `settingSchemas`, with the types from the task table.
  - `whatsappNumber` is `^\d{8,15}$`. `notifyEmails` is 1-5 emails. `bankTransferDetails` is at most 1000. `messengerPage` is at most 100. `adminUrl` and `siteUrl` accept only http(s).
  - `getSettings()`, `getPublicSettings()` and `updateSettings(partial, userId)` are exported through `index.ts`. `updateSettings` is one `INSERT ... ON CONFLICT`, so it is atomic. The DB test "writes nothing when one value in the patch is invalid" covers that.
  - `getSettings` reads `value::text` and parses it itself, so a stored `"0012345678"` stays a string. A DB test covers it.
- **APIs:** web `GET /api/settings`, admin `GET` (any signed-in user) and `PUT` (owner only). The admin routes are in `adminRoutes`, so the `/api/admin` guard answers signed-out requests with 401. A test covers that.
- **Admin page:** `Settings.tsx` has the field list with hints, "Save settings", `toast.success('Settings saved.')` and a link to `/staff`. The sidebar has "Settings" (`Layout.tsx` line 14), and `/settings` is routed in `App.tsx`.
- **Web wiring:** `useSiteSettings` uses `useSyncExternalStore`. It fetches `/api/settings` once per page load and caches the result in memory. It falls back to the `VITE_*` values while loading and on any error. `Chat.tsx` (WhatsApp and Messenger) and `Planner.tsx` (the mailto email) use it. `site-settings.test.ts` covers the fallback.
- **Tests restore real rows.** The DB test snapshots all 7 keys in `beforeEach` and restores them in `afterEach`. The admin tests stub the DB, except `settings.session.test.ts`, which only does the 403 and read-only checks.
- **Ownership:** I did not run into any T07 change outside the allowed paths. The `zod` dependency line in `packages/db/package.json` is recorded in `AUTONOMOUS-DECISIONS.md`. Other modified paths in `git status` (catalog, auth, T05/T10/T12) belong to earlier tasks.

## Review findings (none block)

1. **Staff can read the private settings** (`notifyEmails`, `bankTransferDetails`) via `GET /api/admin/settings`. This is a recorded decision. Revisit it if bank details become sensitive.
2. **`notifyEmails` cannot be cleared once set.** The schema requires 1-5 entries, so an empty list gets 422. It is documented in `settings.ts`.
3. **No consumer reads `bankTransferDetails`, `adminUrl`, `siteUrl` or `notifyEmails` yet.** That is expected for T07.
4. **Gate H2 is unverified:** whether Vercel keeps the original `/api/settings` path after the `/api` rewrite.
5. **DB tests are not type-checked** (`packages/db` tsconfig excludes tests). Admin tests are type-checked.
6. **The DB settings test deletes and re-inserts real rows** in `afterEach`. If the process dies between the two, real settings could be lost. Consider running DB tests against `DATABASE_URL_TEST` only.
7. **`apps/web/src/lib/site-settings.ts` module state.** It keeps one request per page load and never retries a failure. That matches "fetch once", but a transient failure keeps the `VITE_*` values until a reload.
8. I did not read the Settings page in a browser. The mock-up's Settings section was unreadable earlier.

## What remains

- **Human check:** change `whatsappNumber` in the admin and see the chat button on the web follow within about 5 minutes.
- Gate H2 on a real Vercel deployment.

## Ask first

- Nothing for code. See "Graph" for the blocked memory write.

## Graph

The memory MCP tools (`open_nodes`, `add_observations`) were denied in this unattended run ("not on the allow list"), so I did not reconcile the graph. I did not touch `confidence.jsonl` either, so the sidecar and the graph stay consistent (row 103, conf V, dated 2026-11-28).

Suggested observation for "Decision: Cirrus site settings (site_settings, public/private split)", to add in an interactive session: "2026-12-01 T07 verify (DONE): fresh @cirrus/db 88, @cirrus/admin 74, @cirrus/web 28 tests pass against the migrated DB; root install/build/check-types/lint/test exit 0 (cache hits); migration 0003 matches the schema; H2 and the browser UI remain unchecked." After that, bump the row's `on` date and its note, and remove "Gate commands and DB tests were NOT run by the verifier". Nothing was deleted, and I did not touch Memory Model, Graph Legend or Playbook.

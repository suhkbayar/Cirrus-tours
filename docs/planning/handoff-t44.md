STATUS: DONE

# T44 verify: admin gear management (step 5, independent verifier)

I changed no source files. The only writes are this handoff (replacing the Claude track's earlier draft) and nothing in `AUTONOMOUS-DECISIONS.md` (its T44 entries at lines 470-492 already cover every decision below).

## Commands I ran (all exit 0)

| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | "Already up-to-date", success |
| `yarn workspace @cirrus/db test` | 9 files, 247 passed, 0 skipped (run fresh, with the DB reachable, so the `describeDb` gear tests really ran) |
| `yarn build` | 5/5 tasks successful (turbo cache hit; admin vite build output seen) |
| `yarn check-types` | 8/8 successful (cache hit) |
| `yarn lint` | 2/2 successful (cache hit) |
| `yarn test` | 8/8 successful (cache hit) |
| `yarn workspace @cirrus/admin test` (extra, fresh) | 29 files, 338 passed, 5 skipped |

Note: the root `yarn test` result I saw was a turbo cache replay from the orchestrator's run. It reports admin as 311 passed and 32 skipped, so the DB-backed admin tests were skipped in that run. My fresh direct admin run skips only 5. The orchestrator's uncached root run should therefore be re-checked, or run with `DATABASE_URL` passed through, if it needs to prove the DB tests.

## Rubric

1. **Acceptance criteria**
   - *Price change on the marketplace*:
     - `updateGear` writes `price_cents`, and `admin-gear.test.ts` "a price change shows in the storefront list" asserts `listActiveGear` reflects it.
     - The cache window and `PRICE_CHANGED` at checkout are existing T13/T20/T21 behaviour, and I did not re-test them end to end.
   - *Root build, check-types, lint and test*: all exit 0 (above).
   - *Scope items*:
     - `GET`, `POST` (201), `PUT /order`, `PUT /:id` and `PATCH /:id` are in `apps/admin/server/routes/gear.ts`.
     - `PUT /order` is registered before `/:id`, and the route test "routes PUT /order to the reorder, not to /:id" covers it.
     - The Gear page has the table (photo, name, price, tags, Active toggle), drag-reorder, and a drawer with EN/MN fields, dollars, switches, multi-selects and one photo.
     - Photo uploads go to `gear/<id>/` through `replaceGearPhoto`.
   - *Deactivating*:
     - `listActiveGear` filters `active = true`.
     - The test "deactivating hides an item from the storefront but not from the admin or order lookups" checks that `listAdminGear` and `getGearByIds` still return it.
2. **Contract**
   - Errors map through `ADMIN_GEAR_ERROR_STATUS`.
   - The zod schemas are shared by the db layer and the route layer.
   - The error shape is `HttpError(status, code, message, fields)`.
   - No schema or migration change: `git status` shows no new migration beyond 0004/0005, which belong to T30/T50.
   - `uploads.ts` and `upload-target.ts` are untouched; `upload-target.ts` already accepts the `gear/<id>/` prefix and checks the row exists.
3. **Conventions** (copied from the tours pattern)
   - The error class lives in `@cirrus/db` and the route layer converts it.
   - The stale check is one guarded `UPDATE` on `date_trunc('milliseconds', updated_at)` with `bumpedUpdatedAt`.
   - API code is under `server/`, not `api/`.
   - Responses are `no-store`.
   - DB tests use a unique id prefix and delete only the rows they recorded.
   - The T44 decisions in `AUTONOMOUS-DECISIONS.md` (lines 470-492) cover:
     - the photo-less inactive create,
     - the stricter id,
     - discarding the old blob,
     - which calls bump `updated_at`,
     - the comma rule.
4. **Tests for the required areas**
   - *id rules*: valid and invalid ids, the reserved `order`, and the leading or trailing hyphen, in the db tests and over HTTP in `gear.test.ts`.
   - *stale check*: "refuses a stale update with STALE_GEAR and writes nothing", plus a 409 at the route.
   - *active filter*: covered (see above).
   - *extras*: `PHOTO_REQUIRED` in both directions, reorder with a partial, duplicated or unknown id set, 401 without a session, 405 `Allow`, and no leaking of unexpected error text.
   - *UI*: `gear-model.test.ts` (33), `gear-api.test.ts` (10) and `render.test.tsx`.
5. **Diff review.** I read all of `admin-gear.ts`, `routes/gear.ts`, `Gear.tsx`, `GearPhotoField.tsx`, `gear-api.ts` (the upload and replace flow) and the submit and toggle logic in `GearDrawer.tsx`. I found no correctness bug. Minor, non-blocking points are below.
6. **Memory graph**: not called, as instructed. The graph updates I'd make are listed below.

`packages/db/src/index.ts` and `routes/index.ts` now hold both the T44 lines (`admin-gear`, `registerGear`) and the T60 lines (`dashboard`, `registerDashboard`). They coexist with no duplicate export and the build passes.

## Findings (all minor, none blocking)

1. **`photoUrl` is not checked as a URL.** `gearUpdateSchema` and `gearCreateSchema` accept any string up to 2000 characters, so an authenticated staff user could save a non-blob URL that the storefront renders as `<img src>`. The risk is low (staff only, and `img src` does not run `javascript:`), but an `https:` check would be cheap. This is the same as the tours behaviour, as far as I can tell. I did not check `admin-tours.ts`.
2. **`reorderGear` has a race window.** It reads the id list first, then runs the batch. The in-batch `count(*)` check catches an added or removed item (STALE_GEAR). It cannot catch an add plus a delete between the read and the batch. The consequence is a wrong order for a moment, and the next load fixes it. This is the same Neon HTTP no-transaction limit already noted for staff.
3. **Photo upload sends saved values only.** `replaceGearPhoto` PUTs the item's saved fields, not unsaved form edits. This is documented in the code and shown in the UI text ("saved as soon as it is uploaded"). Unsaved drawer edits stay in the form and are saved by the normal Save.
4. **Test coverage gaps.**
   - There is no browser or drag check: dnd-kit drag, the real Vercel Blob upload and the drawer have only render and pure-helper tests.
   - `sortable={!reordering}` blocks a second drag while a save is in flight, which I only read, not exercised.
   - Admin db tests are not type-checked (the tsconfig excludes `*.test.ts` in `packages/db`, a known earlier decision).
5. **Cached root test run.** See the note under the command table: the root `yarn test` replay skipped the 32 DB-backed admin tests.

## What remains (humans or the orchestrator)

- Gate H4 (`BLOB_READ_WRITE_TOKEN`): a real gear photo upload and replace is unverified.
- Gate H2 (the Vercel `/api` rewrite): `/api/admin/gear/:id` and `/order` rely on the original path surviving the rewrite. This has not been verified on a deployment for these routes. Earlier notes say it holds for `/api/auth/*`.
- A manual browser pass on the Gear page: create, upload, activate, drag, and a stale save from two tabs.
- The live acceptance check on the storefront: change a price in the admin, wait out the cache window, and confirm that an older open cart gets `PRICE_CHANGED` and recovers.
- The orchestrator's uncached `yarn test --force` with the DB URL passed through, so the DB-backed admin tests run in the root gate.

## Pending graph writes (memory graph unavailable this run)

- **Decision: Cirrus db schema modules and DB test harness**: add a "2026-12-02 T44 verify (DONE)" observation:
  - `packages/db/src/admin-gear.ts` exports `AdminGearError` with `ADMIN_GEAR_ERROR_STATUS` (`GEAR_NOT_FOUND` 404, `GEAR_ID_TAKEN` 409, `STALE_GEAR` 409, `PHOTO_REQUIRED` 422, `VALIDATION_FAILED` 422).
  - It also exports the gear zod schemas and `listAdminGear`, `getAdminGear`, `createGear`, `updateGear`, `setGearActive` and `reorderGear`.
  - `createGear` stores `active=false`, `photoUrl=''`, and `sortOrder = max+1`.
  - The id is `^[a-z0-9-]{2,40}$` with no leading or trailing hyphen, and `order` is reserved.
  - `PATCH` active bumps `updated_at`, and reorder does not (one `CASE` UPDATE plus a count guard in a batch).
  - Activating without a photo gives 422.
  - `@cirrus/db` tests were 247/247.
- **Decision: Cirrus API routes use @cirrus/server toolkit**: add an observation that `apps/admin/server/routes/gear.ts` (`registerGear`, last in `adminRoutes`) serves `GET`/`POST`/`PUT order`/`PUT :id`/`PATCH :id` under `/api/admin/gear`. `PUT /order` is registered before `/:id`, and `gear.test.ts` mocks `@cirrus/db`.
- **Decision: Cirrus admin auth (Better Auth, owner/staff roles)**: add an observation that the admin Gear UI lives in `apps/admin/src/pages/Gear.tsx` and `components/gear/`. `replaceGearPhoto` uploads to `gear/<id>/`, saves via `PUT`, and discards the old blob client-side through `/uploads/discard`. `dollarsToCents` accepts commas only in the `1,200` form. Gates H2 and H4 are unverified for these routes.
- **Convention to add**: a vitest result replayed from the turbo cache can come from a run without `DATABASE_URL`. Skipped counts differ (32 skipped in the root replay, 5 in a direct run), so check the skipped count before trusting a green root test.

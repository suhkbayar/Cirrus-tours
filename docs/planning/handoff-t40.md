STATUS: DONE

# T40 verify (step 5): Admin tours API

Verifier: a separate agent, not the one that wrote the code. No source files were changed. This replaces the earlier BLOCKED handoff: the T22 failure it reported is gone.

## Commands I ran (all from the repo root)
| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0 ("Already up-to-date") |
| `yarn build` | exit 0, 5/5 tasks (turbo cache hit) |
| `yarn check-types` | exit 0, 7/7 tasks (turbo cache hit) |
| `yarn lint` | exit 0, 2/2 tasks (turbo cache hit) |
| `yarn test --force` (uncached) | exit 0, 7/7 tasks |

The uncached test counts were: email 20, server 45, web 80, db 122 (5 files, 0 skipped), admin 112 passed and 5 skipped (the same staff tests that skipped before).
- The db tests ran against the database and were not skipped.
- The earlier T22 failure (`orders.test.ts` "returns the total quantity of line items", `itemCount` 0 instead of 5) now passes.

## Acceptance criteria
1. **"Editing and publishing shows on `/api/catalog`."** Met at db level.
   - The test "shows a published edit on the public catalogue with the fallback price" goes through `listPublishedTours`, which is what `/api/catalog` returns.
   - Not checked on a deployment or through the web route, and the 300 s cache window is not tested.
2. **"Two concurrent saves: the second gets 409, nothing lost silently."** Met.
   - The first statement of the `updateTour` batch locks the row only if `date_trunc('ms', updated_at)` equals the loaded value, and divides by zero otherwise. That aborts the whole batch, and the error then maps to `409 STALE_TOUR` with the exact message from the task.
   - Tests: "rejects a stale save with 409 and keeps the first save", "lets exactly one of two concurrent saves win", and "accepts the updatedAt of a row written with microsecond precision".
3. **Root build, check-types, lint, test.** Met (table above).

## Scope items 1–12
- **1–3. List, create, read.** Present in `admin-tours.ts`.
  - The list returns every field the task asks for.
  - Price falls back to the lowest upcoming departure price.
  - Cover is the position-0 photo.
  - Creating a draft gives slugs `base`, `base-2`, `base-3`, with a retry on a unique violation.
  - Read returns past departures with `seatsLeft`.
- **4. Update.**
  - Days are matched by id, and unknown or duplicate ids or a foreign `photoId` give 422 with `fields`.
  - It deletes missing days, shifts the rest by +1000, updates the kept ones, and inserts the new ones, all in one batch.
  - The slug is locked after the first publish (`SLUG_LOCKED`, 422), and a duplicate slug gives `SLUG_TAKEN` (409).
- **5. Publish and unpublish.**
  - `publishProblems` covers all the required fields, and any gap gives `422 NOT_PUBLISHABLE` with dotted `fields`.
  - It reports `photos`, `photos.N.altEn`, `itinerary` and `itinerary.N.titleEn`.
- **6. Duplicate.** A draft named "<name> (copy)" with a new slug, copied photos and days (the days' `photoId` remapped), and no departures. One batch.
- **7. Archive and restore.** `DELETE` archives (idempotent), `POST /restore` makes it a draft. There is no hard delete.
- **8. Departures.**
  - Capacity cannot go below `seats_taken`: the check is in the UPDATE itself, and a failure re-reads to tell 404 from `409 CAPACITY_BELOW_TAKEN`.
  - Delete is a guarded `DELETE ... WHERE seats_taken = 0`, which gives `409 DEPARTURE_HAS_BOOKINGS`. No bookings table exists, so `seats_taken > 0` stands in for "a booking references it". This is recorded in AUTONOMOUS-DECISIONS.md.
- **9. Photos.** Add (appended at max+1), reorder (the ids must be exactly the tour's photos, with an in-batch abort if the count changed), update alt text, and delete (returns the URL and closes the position gap).
- **10. Price rule.** `catalog.ts` `toTourDTO` now uses `row.priceFromCents ?? minDeparturePriceCents(row.departures)`. The row only holds upcoming departures, so the minimum is over upcoming ones.
- **11. Completeness.** Per language, rounded; the basics plus each day's title and description. Unit-tested.
- **12. Tests.** `admin-tours.test.ts` (db) covers slugify, completeness, publish problems, the price rule, malformed ids, and the DB scenarios for every rule above. `tours.test.ts` (routes) covers the HTTP layer.

## Contract and conventions
- **File ownership.** Changes stay inside the T40 file list.
  - `packages/db/src/index.ts` has one export line.
  - `apps/admin/server/routes/index.ts` adds `registerTours`, and T22 added `registerOrders` after it as the agreed ordering says.
  - `catalog.ts` only has the rule 10 change plus the new `minDeparturePriceCents` helper.
  - No schema or migration changes.
  - Nothing under `apps/admin/src/**` belongs to T40.
- **Router and toolkit.**
  - The 16 routes are registered exactly as in the approved plan, behind the existing `/api/admin` session guard.
  - Every response carries `cache-control: no-store`.
  - `AdminTourError` is mapped to `HttpError` with `fields`, and other errors fall through to the router's generic 500.
  - `readJson` and `readQuery` come from `@cirrus/server`.
  - The PUT body limit is raised to 512,000 bytes.
- **Test hygiene.** Test rows use `test-t40-<uuid>` slugs. `afterEach` deletes only the recorded ids, and cascades remove the children. I did not query the database for leftover rows.

## Findings (none blocking)
1. **`catalog.ts` style slip.** The line `const toPhotoDTO =(photo: ...` is missing a space after `=`. Lint doesn't cover `packages/*`, so nothing caught it. Cosmetic.
2. **Photo races are only partly guarded.**
   - `deletePhoto` reads the photo and then runs a batch without a guard. Two simultaneous deletes in one tour could shift positions incorrectly.
   - `reorderPhotos` does guard against a changed photo count.
   - Photo and departure writes do not bump `tours.updated_at`, by design (recorded decision).
3. **Tests not type-checked.** `packages/db` tests are excluded from `tsc` (a known gap since T04), so `admin-tours.test.ts` is only checked at run time.
4. **Publish and the other status changes skip the stale check.** They don't take `updatedAt`, so they always succeed and bump it. This is recorded in AUTONOMOUS-DECISIONS.md.
5. **Photo URL is any http(s) URL.** It is not restricted to the app's own blob storage; T43 owns the upload.
6. **Open Vercel path check (H2).** Multi-segment routes such as `/api/admin/tours/:id/photos/order` depend on Vercel keeping the original path after the `/api` rewrite. The notes say this holds for `/api/auth/*` in production, but I did not verify the new routes on a deployment.

## What remains
- A real-deployment check that an edit shows on the web's `/api/catalog` after the cache window.
- Rerunning the whole gate set after both tracks' final merge is the orchestrator's job; the orchestrator also owns `db:seed --expect-noop`, which I did not run.

## Graph reconcile (step 6): not done
- The memory MCP tools were refused by the hook: `mcp__phi-memory__search_nodes` and `add_observations` both failed with "not on the allow list for unattended runs".
- I did not retry, and I did not touch `confidence.jsonl`, because no graph entity changed.
- The new `confidence.jsonl` row and observations below are for the orchestrator or a later attended session to apply.

### Ask first / for a later session (graph writes)
- Add to `Decision: Cirrus API routes use @cirrus/server toolkit` (or a new `Decision: Cirrus admin tours API`):
  - **T40 summary.** `admin-tours.ts` plus `tours.ts` (16 routes), `AdminTourError` with `ADMIN_TOUR_ERROR_STATUS`, and `toHttpError` in the route layer.
  - **Stale check.** `updateTour` runs a division-by-zero in-batch guard that locks the row, because Neon HTTP has no interactive transactions.
  - **`updated_at` convention.** `updated_at` is set to `date_trunc('milliseconds', greatest(now(), old + 1ms))`. PUT, publish, unpublish, archive, restore and duplicate bump it; photo and departure endpoints don't.
  - **Departure delete.** The guard is `seats_taken = 0` until a bookings table exists.
  - **Findings.** The minor items above.
- Update that entity's `confidence.jsonl` row (currently `conf: V`, on 2026-12-01) in the same step. Add the src paths `packages/db/src/admin-tours.ts`, `packages/db/src/admin-tours.test.ts`, `apps/admin/server/routes/tours.ts` and `apps/admin/server/routes/tours.test.ts`.
- I did not create or delete any entity, and I did not touch Memory Model, Graph Legend or Playbook.

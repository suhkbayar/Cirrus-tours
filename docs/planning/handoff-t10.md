STATUS: DONE

# T10 verify (third pass): catalog schema

Everything in the rubric holds except the `db:seed --expect-noop` gate, which I did not run. The rules reserve seed scripts for the orchestrator, so it still has to run that command. I changed no source files.

The new change since the second pass is one extra test in `apps/web/src/catalog-dto.test.ts`. It asserts that `regions` in `travel.ts` has the same ids, in the same order, as `REGIONS` from `@cirrus/db/types`, and that each `name` matches. That closes the reorder risk I listed as minor last time.

## Findings (with evidence)

1. **Schema matches the task.** `packages/db/src/schema/catalog.ts` has the enums and five tables. The `toursRelations` key is `itineraryDays` (line 192), so it no longer collides with the `tours.days` column.
2. **Queries match the task.** I read `packages/db/src/catalog.ts` in full.
   - `findTours` is one relational query with `with: { photos, itineraryDays, departures }`.
   - Departures are filtered with `start_date >= current_date`.
   - `seatsLeft = max(0, capacity - seatsTaken)`.
   - `toTourDTO` reads `row.days` (the number) and `row.itineraryDays` (the stops).
   - `listActiveGear` and `getGearByIds` are one select each, and `getGearByIds([])` makes no query. Every query is within the limit of 3 round trips.
   - The two-step photo reorder is documented in the header comment.
3. **Migrations.** `packages/db/drizzle` holds `0000_init.sql`, `0001_T10_catalog.sql` and later migrations from other tasks. `git diff` on `0000_init.sql` is empty. I did not touch `drizzle/`.
4. **Type-level check** is a test (`apps/web/src/catalog-dto.test.ts`). `tsc` checks it in `build` and `check-types`.

## Minor, non-blocking
- `seedCatalog({ force: true })` updates existing rows without counting them in `SeedSummary`. The CLI treats `--force` as non-noop anyway.
- `packages/db/src/seed/catalog.test.ts` hard-codes the skipped counts (22 photos, 19 days, 6 tours, 17 gear), so it needs updating when the snapshot changes.
- `packages/db` tests are excluded from `tsc`, so `check-types` does not type-check them. This was recorded in T04.
- Gear order falls back to `name_en` when `sort_order` is null. That is fine for the current data.

## Rubric
1. **Acceptance criteria:** met. The generated migration is `0001_T10_catalog.sql`, the DB tests pass against the migrated database, the type-level test exists, and root `build`, `check-types`, `lint` and `test` pass.
2. **Contract:** met. Enums, DTOs, constants and the four queries match the task, and `TourDTO.days` is a number.
3. **Conventions:** met. Raw-query counts are within the limit, and the plain unique index has its reorder documented.
4. **Commands, run by me from the repo root:**
   - `yarn install --frozen-lockfile`: pass.
   - `yarn workspace @cirrus/db test`: pass, 4 files and 88 of 88 tests, run fresh.
   - `yarn build`, `yarn check-types` and `yarn lint`: pass, all turbo cache hits.
   - `yarn test`: pass. Admin ran fresh with 74 of 74 tests, and the other 4 of 7 tasks were cache hits.
   - `yarn workspace @cirrus/db db:seed --expect-noop`: not run (see the top of this file).
5. **Diff review:** done, see the findings. Most of the 79 files that were already changed belong to other tasks (T05, T07, T12), and I left them out of the judgement.
6. **Graph reconcile: not done.** The unattended-run hook rejected `mcp__phi-memory__add_observations` ("not on the allow list"). I did not touch `confidence.jsonl`, so it stays in step with the graph.

## Ask first
Nothing needs approval. If someone can write the graph, this observation should go on `Decision: Cirrus db schema modules and DB test harness`:

> 2026-12-01 T10 third verify (DONE): `@cirrus/db` test 88/88, root build/check-types/lint/test exit 0. The new web test asserts that `regions` matches the order of `REGIONS`.

The note in that entity's `confidence.jsonl` row should be updated in the same step.

## What remains
- The orchestrator runs `yarn workspace @cirrus/db db:seed --expect-noop` and expects exit 0. The seed test "does not insert anything on a second run" passes, which is the same check in test form.
- The graph observation above is not written.

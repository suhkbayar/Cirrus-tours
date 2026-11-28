---
id: T04
title: Split the DB schema into modules and add a DB test harness
phase: 0-foundation
depends_on: [T01]
gates: []
locks: [db-schema]
executor: claude
size: S
---
# T04 — DB structure and tests

## Goal
Prepare `packages/db` for many features: one schema module per domain, plus tests that run against the database.

## Scope
1. **Split the schema.**
   - Move `src/schema.ts` to `src/schema/orders.ts`, and add `src/schema/index.ts` that re-exports every module.
   - Point `drizzle.config.ts` at `./src/schema/index.ts`.
   - Keep the public `@cirrus/db/schema` export working.
   - `yarn workspace @cirrus/db db:generate` must report **no schema changes**. If it generates a migration, the
     move changed something; fix that instead of committing the migration.
2. **Types-only subpath.** Add a `@cirrus/db/types` export (`src/types.ts`) for DTOs and constants that frontends
   may `import type` without pulling in server code.
   - Move the order request and confirmation types from `apps/web/src/api/orders.ts` here.
   - The web keeps re-exporting them, so nothing else changes yet.
3. **Test database URL.** The test helper (item 4) points `getDb()` at `DATABASE_URL_TEST` when it is set, and
   otherwise at `DATABASE_URL`, before the first query.
   - In pre-launch mode (decisions.md) only `DATABASE_URL` exists, so tests use it.
   - After launch, setting `DATABASE_URL_TEST` moves the tests to a separate branch with no code change.
   - Leave `drizzle.config.ts` on `DATABASE_URL`, so `db:migrate` always targets the main database.
4. **Test harness.**
   - Add `vitest` and `"test": "vitest run"` to `packages/db`.
   - Add `src/test/db.ts`, exporting `describeDb`. It is `describe` when a database URL is set, and otherwise
     `describe.skip` with a one-line console note.
   - Tests must not assume an empty database. They create rows with unique values, such as an
     `e2e+<random>@example.com` contact, and delete exactly those rows in `afterEach` or `afterAll`.
   - Add a small `resetDbCacheForTests()` in `client.ts` if needed.
5. **Tests for the existing order functions.**
   - `createOrder` computes `totalCents` from the items and rejects an empty item list.
   - The database rejects a hotel delivery without an address or date.
   - `getOrderByCode` returns the order's items.
   - `setOrderStatus` updates `updatedAt`.
   - Order codes match `^CT-[A-HJ-NP-Z2-9]{8}$`.
   - Every test deletes the rows it created.

## Out of scope
New tables.

## Acceptance criteria
- [ ] `db:generate` reports no changes, and no new file appears in `drizzle/`.
- [ ] With a database URL set, `yarn workspace @cirrus/db test` passes and leaves no rows behind. Without one,
      the tests are skipped and the command still exits 0.
- [ ] `apps/web` still builds, and its checkout still compiles against the moved types.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn workspace @cirrus/db db:generate   # expect "No schema changes"
yarn workspace @cirrus/db test
yarn build && yarn check-types && yarn lint && yarn test
```

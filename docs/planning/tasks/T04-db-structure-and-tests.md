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
This task moves code only; the database schema does not change.

## Ownership
- `packages/db/src/**`, including the new `packages/db/src/schema/**` (schema allowlist for this task)
- `packages/db/package.json`, `packages/db/tsconfig.json`, `packages/db/drizzle.config.ts`,
  `packages/db/vitest.config.ts` (new)
- `apps/web/src/api/orders.ts` (types move out, re-exports stay)
- `turbo.json` (`passThroughEnv` on the `test` task only)
- `yarn.lock` (through `yarn workspace @cirrus/db add -D vitest` only)

Never write `packages/db/drizzle/**`: no migration is created by this task.

## Database access
Pre-launch mode (decisions.md → Mode, resolved by the project owner on 2026-11-28): there is one Neon database. It
has no users or customer data, and the owner approved running the `packages/db` tests against it. That is the only
database access this task has:

- You may run `yarn workspace @cirrus/db test`. The tests create rows with unique values and delete exactly those
  rows.
- Do not run `db:generate`, `db:migrate`, `db:push`, `db:studio` or `drizzle-kit`. The orchestrator's gate runs
  `db:generate` as a drift check (it compares the schema with `drizzle/meta`; it does not connect to the database).
- Do not read or print `packages/db/.env` or `DATABASE_URL`. Code loads it; you never look at it.

## Scope
1. **Split the schema.**
   - Move `src/schema.ts` to `src/schema/orders.ts`, and add `src/schema/index.ts` that re-exports every module.
   - Update the imports in `src/client.ts`, `src/index.ts` and `src/orders.ts`.
   - Point `drizzle.config.ts` at `./src/schema/index.ts`.
   - Keep the public `@cirrus/db/schema` export working: update the `exports` map to `dist/schema/index.*`.
   - The schema itself must not change: the gate's `db:generate` must report **no schema changes** and leave
     `drizzle/` untouched.
2. **Types-only subpath.** Add a `@cirrus/db/types` export (`src/types.ts`) for DTOs and constants that frontends
   may `import type` without pulling in server code.
   - Move the order request and confirmation types from `apps/web/src/api/orders.ts` here.
   - The web keeps re-exporting them from `apps/web/src/api/orders.ts`, so nothing else changes yet.
3. **Test database URL.** The test helper (item 4) points `getDb()` at `DATABASE_URL_TEST` when it is set, and
   otherwise at `DATABASE_URL`, before the first query.
   - In pre-launch mode only `DATABASE_URL` exists, so tests use it.
   - After launch, setting `DATABASE_URL_TEST` moves the tests to a separate branch with no code change.
   - Leave `drizzle.config.ts` on `DATABASE_URL`, so `db:migrate` always targets the main database.
4. **Test harness.**
   - Add `vitest` (same version as `packages/server`) and `"test": "vitest run"` to `packages/db`.
   - Add `packages/db/vitest.config.ts`. It loads `packages/db/.env` into `process.env` the same way
     `drizzle.config.ts` does (`process.loadEnvFile`, resolved relative to the config file, ignored when the file is
     missing), and never overrides variables that are already set.
   - In `turbo.json`, give the `test` task `"passThroughEnv": ["DATABASE_URL", "DATABASE_URL_TEST"]`, so values set
     in the environment (CI, Vercel) reach the tests.
   - Add `src/test/db.ts`, exporting `describeDb`. It is `describe` when a database URL is set, and otherwise
     `describe.skip` with a one-line console note. Exclude `src/test/**` and `*.test.ts` from the `tsc` build
     output.
   - Tests must not assume an empty database. They create rows with unique values, such as an
     `e2e+<random>@example.com` contact, and delete exactly those rows in `afterEach` or `afterAll`. Never delete
     by anything broader than the ids or emails the test created.
   - Add a small `resetDbCacheForTests()` in `client.ts` if needed.
5. **Tests for the existing order functions.**
   - `createOrder` computes `totalCents` from the items and rejects an empty item list.
   - The database rejects a hotel delivery without an address or date.
   - `getOrderByCode` returns the order's items.
   - `setOrderStatus` updates `updatedAt`.
   - Order codes match `^CT-[A-HJ-NP-Z2-9]{8}$`.
   - Every test deletes the rows it created.

## Out of scope
- New tables, columns, indexes or migrations.
- Any change to the order functions' behaviour. If a test shows a bug, keep the test, mark it `it.todo` with a
  one-line reason, and list it in the handoff as a follow-up.

## Acceptance criteria
- [ ] The gate's `db:generate` reports no changes, and nothing new appears under `packages/db/drizzle/`.
- [ ] With a database URL set, `yarn workspace @cirrus/db test` passes and leaves no rows behind. Without one,
      the tests are skipped and the command still exits 0.
- [ ] `apps/web` still builds, and its checkout still compiles against the moved types.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Run each command from the repo root; every one must exit 0. The first three are the drift check: `db:generate`
must not write anything under `packages/db/drizzle`.

```
yarn workspace @cirrus/db db:generate
git diff --exit-code -- packages/db/drizzle
test -z "$(git status --porcelain -- packages/db/drizzle)"
yarn install --frozen-lockfile
yarn workspace @cirrus/db test
yarn build
yarn check-types
yarn lint
yarn test
```

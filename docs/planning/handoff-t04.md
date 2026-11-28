STATUS: DONE

# T04 verify: DB schema modules and test harness

Verifier: not the author. No source files were changed. Writes: this file, the memory graph (one new Decision entity) and its row in `confidence.jsonl`.

## Commands I ran (all exit 0)
| Command | Result |
|---|---|
| `yarn workspace @cirrus/db db:generate` | "No schema changes, nothing to migrate" (2 tables, 14 and 6 columns). drizzle-kit 0.31 loads `schema/index.ts` with its `./orders.js` import without trouble, so the risk in the plan did not occur. |
| `git diff --exit-code -- packages/db/drizzle` | clean |
| `test -z "$(git status --porcelain -- packages/db/drizzle)"` | clean (nothing new under `drizzle/`) |
| `yarn install --frozen-lockfile` | up to date. `yarn.lock` is not in `git status`, so it is unchanged. |
| `yarn workspace @cirrus/db test` | 1 file, 9 of 9 tests pass against the database (4.1s) |
| `yarn build` | 4 of 4 tasks succeeded (cache hits replayed). web and admin built. |
| `yarn check-types` | 4 of 4 succeeded |
| `yarn lint` | 2 of 2 succeeded |
| `yarn test` | 6 of 6 succeeded. `@cirrus/db:test` ran fresh (9 of 9), not from cache. server: 45, web: 4, admin: 4. |

Extra check: `DATABASE_URL= DATABASE_URL_TEST= yarn workspace @cirrus/db test` skipped all 9 tests and exited 0.

## Acceptance criteria
1. **`db:generate` reports no changes and `drizzle/` is untouched.** Met, see the table above.
2. **With a URL set, the tests pass and leave no rows behind. Without one, they skip and exit 0.**
   - The pass and the skip are both verified. I did not query the database afterwards, so "no rows left behind" is checked by reading the code only.
   - `afterEach` deletes by `inArray(orders.id, createdIds)`. The order items go through the FK cascade.
   - It then deletes by exactly the recorded unique `e2e+<uuid>@example.com` emails.
   - Nothing broader than that is deleted.
3. **`apps/web` still builds and its checkout compiles against the moved types.** Met. `apps/web/src/api/orders.ts` imports and re-exports from `@cirrus/db/types`, and the web `check-types` and `build` pass. `Checkout.tsx` is unchanged.
4. **Root `build`, `check-types`, `lint` and `test` pass.** Met.

## Scope and standards checked
- **Schema split.**
  - `src/schema.ts` is deleted, and `src/schema/orders.ts` and `src/schema/index.ts` exist.
  - `client.ts`, `index.ts` and `orders.ts` import from `./schema/index.js`.
  - `drizzle.config.ts` points at `./src/schema/index.ts` and stays on `DATABASE_URL`.
  - `exports["./schema"]` points at `dist/schema/index.*`.
  - I did not diff `orders.ts` against the old file byte for byte, because the old file was deleted. The clean `db:generate` shows the schema is unchanged.
- **Types-only subpath.**
  - `src/types.ts` has no imports.
  - `exports["./types"]` points at `dist/types.*`, and both files exist in `dist`.
  - `index.ts` does not re-export it. That is correct, because `DeliveryMethod` and `PaymentMethod` would collide with the schema's.
- **Test database URL.**
  - `src/test/db.ts` copies `DATABASE_URL_TEST` into `DATABASE_URL` and calls `resetDbCacheForTests()` when the module loads, before any query.
  - `resetDbCacheForTests` is in `client.ts` and is not exported from `index.ts`.
- **Harness.**
  - vitest is `^5.1.2`, the same range as `packages/server`.
  - `"test": "vitest run"` is in the db scripts.
  - `vitest.config.ts` uses `process.loadEnvFile` relative to the config file, ignores a missing file and never overrides variables that are already set.
  - `turbo.json`'s `test` task has `passThroughEnv: [DATABASE_URL, DATABASE_URL_TEST]`.
  - `describeDb` is `describe` or `describe.skip`.
  - `tsconfig.json` excludes `src/test/**` and `*.test.ts`. `dist` has no test files.
- **Tests.** All five items from the scope are covered.
  - `createOrder` total: 500×2 + 1250 = 2250, re-read through `getOrderByCode`.
  - Empty item list: rejected with "at least one item", and no row is stored.
  - Hotel delivery without an address, and without a date: both are rejected, and the error chain contains `orders_hotel_delivery_check`.
  - `getOrderByCode`: returns the items, and `undefined` for an unknown code.
  - `setOrderStatus`: `updatedAt` is no earlier than the time taken just before the call.
  - Code format `^CT-[A-HJ-NP-Z2-9]{8}$`, and the codes are distinct.
  - There are no `it.todo` entries, and I found no bugs in the order functions.
- **Ownership.**
  - Only the allowed files are touched.
  - `drizzle/` and `yarn.lock` are untouched.
  - `docs/planning/AUTONOMOUS-DECISIONS.md` has two entries in the required format.
  - `turbo.json` also has a `test` task entry with `dependsOn: ["^build"]`. I could not tell from the diff how much of that came from T01 and how much from T04, since `turbo.json` was already modified before this task. The `passThroughEnv` line is the T04 part.

## Findings (none blocking)
1. **Tests are not type-checked.**
   - The `tsconfig.json` exclude also removes them from `check-types`.
   - It is a recorded, reversible decision. A later `tsconfig.build.json` for the build, with tests included in `check-types`, would fix it.
2. **The skip note is not visible in the skipped run.** `describeDb` logs one `console.info` line when no URL is set, but the empty-URL run printed only "9 skipped", not the note. The skip behaviour works. The note is cosmetic and probably swallowed by vitest's console capture.
3. **Clean-checkout `check-types` may fail.**
   - `apps/web` and `apps/admin` resolve `@cirrus/db` and `@cirrus/db/types` through `dist`.
   - `turbo.json`'s `check-types` depends on `^check-types`, not `^build`.
   - This was already true for the T02 `pingDb` import. I did not test a clean checkout, so this is carried over from the plan.
4. **Cached test runs.** Turbo can replay a cached `@cirrus/db:test` without touching the database. Here the root `yarn test` ran it fresh. `passThroughEnv` keeps the env values out of the cache hash, so a cache hit does not prove a database run.
5. **Stale build files.** `dist/schema.js` and `dist/schema.d.ts` are still there. They are git-ignored and nothing references them.
6. **Peer-dependency warning.** `yarn install` warns that vitest in `packages/db` has an unmet `vite` peer dependency. The tests run fine.

## Remains
Nothing blocking for T04.

## Graph
- Created `Decision: Cirrus db schema modules and DB test harness`. It has the schema split, the types subpath, the test harness and the test-cleanup convention. The near-duplicate check found only the T01/T02 `@cirrus/server` decision.
- Added its row to `confidence.jsonl`: `conf: V`, `method: code-read`, `verify: 90d`.

### Ask first
None.

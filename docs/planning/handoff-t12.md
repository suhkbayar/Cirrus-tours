STATUS: DONE

# T12 verify: public catalog API with CDN caching

Verified by a separate agent. No source files were changed by this pass.

## Acceptance criteria
- **Route tests** (met). `apps/web/api/routes/catalog.test.ts` has 5 tests with `@cirrus/db` mocked, all passing in an uncached `vitest run`:
  - 200 `/api/catalog`: keys are exactly `tours`, `gear`, `generatedAt`; `generatedAt` is an ISO string; `cache-control` is `public, s-maxage=300, stale-while-revalidate=86400`.
  - 200 `/api/tours/:slug`: same header; the mock is called with the slug.
  - 404 `TOUR_NOT_FOUND` with `no-store`.
  - 500 on both routes with `no-store`, and the error text (`secret-host`) is not in the body.
- **Draft and archived slugs** (met, indirectly). The route test only mocks `undefined` from `getPublishedTourBySlug`. The real status filter is covered by `packages/db/src/catalog.test.ts` (lines ~288-300: draft, archived and unknown slugs all return `undefined`).
- **Size test** (met). `catalog.size.test.ts` calls the real `GET /api/catalog` with no mock. Output: `[catalog size] 16010 bytes, 6 tours, 17 gear items`. The limit is 150,000 bytes.
- **Root commands** (met). See below.

## Contract and standards
- `catalog.ts` uses `HttpError` and `json` from `@cirrus/server` and the `getPublishedTourBySlug`, `listActiveGear` and `listPublishedTours` queries from `@cirrus/db`. Nothing was added to `packages/**`.
- Ownership is respected. The T12 files are `catalog.ts`, `catalog.test.ts`, `catalog.size.test.ts` (extra, recorded in decisions) and one line in `routes/index.ts`. Other dirty files in `git status` belong to T05 and T10.
- `.js` import suffixes are used. A query failure is not caught, so the router returns the generic 500 with `no-store`.
- No raw-query counts are stated in the task.

## Commands (run by me, repo root)
- `yarn install --frozen-lockfile`: exit 0 (already up to date).
- `yarn build`: exit 0, 5 of 5 tasks (turbo cache hit).
- `yarn check-types`: exit 0, 7 of 7 (turbo cache hit).
- `yarn lint`: exit 0, 2 of 2 (turbo cache hit).
- `yarn test`: exit 0, 7 of 7 (turbo cache hit; admin shows a fresh 62 s run in the replay). I also ran `vitest run` in `apps/web` uncached: 5 files, 12 of 12 tests pass.

## Findings (none blocking)
1. **Size test needs the network.** `catalog.size.test.ts` loads `packages/db/.env` with `process.loadEnvFile` (try/catch) and makes a real DB call whenever `DATABASE_URL` is set. Locally and in the unattended run it did run. If the DB is unreachable or its data changes, `yarn test` can fail on a non-code problem. It skips itself when `DATABASE_URL` is unset. This is recorded in `AUTONOMOUS-DECISIONS.md`.
2. **The size test is data-dependent.** It also asserts at least one tour and one gear item, so an empty database fails it.
3. **Caching.** `s-maxage` and `stale-while-revalidate` are on success responses only. The 404 for an unknown slug is `no-store`, so every miss reaches the DB. That is acceptable at this scale.
4. **Existing web mocks.** `health.test.ts` and `api/index.test.ts` mock only `pingDb`. They still pass because the catalog queries are read lazily inside handlers. A future top-level use of those imports would break them.

## Graph
- Added T12 observations to `Decision: Cirrus API routes use @cirrus/server toolkit`.
- Updated its row in `confidence.jsonl`: added the catalog files to `src` and a note. `conf` stays `V`.
- No entities were created or deleted.

## Claude track re-check (2026-12-01)
No code changes. `yarn install --frozen-lockfile`, `yarn build`, `yarn check-types`, `yarn lint` and `yarn test` all exit 0 (turbo cache hits, 7 of 7 tasks for check-types and test). An uncached `vitest run` of `catalog.test.ts` and `catalog.size.test.ts` in `apps/web` passes 6 of 6, so the size test ran against the real DB and was not skipped. The last printed size stays 16,010 bytes.

## Step 5 verify re-run (2026-12-01, separate verifier, no source changes)
- `yarn install --frozen-lockfile`: exit 0 (already up to date). `yarn build`: exit 0, 5 of 5 (turbo cache). `yarn check-types`: exit 0, 7 of 7. `yarn lint`: exit 0, 2 of 2. `yarn test`: exit 0, 7 of 7 (cache replay; admin 64 s).
- `yarn vitest run api/routes/catalog.test.ts api/routes/catalog.size.test.ts` in `apps/web`, uncached: 2 files, 6 of 6 pass, none skipped, so the size test ran against the real DB. I did not capture the byte line this time; the last measured value stays 16,010 bytes (6 tours, 17 gear), limit 150,000.
- Diff review: `catalog.ts` (25 lines) matches the spec. Routes, `HttpError(404, 'TOUR_NOT_FOUND')`, cache header on success only, errors left to the router (`no-store`). `routes/index.ts` has the catalog registrar line. The `registerSettings` line in the same file belongs to another task (T07), not T12. Nothing under `packages/**` or `apps/web/src/**` is part of T12.
- Graph: the existing T12 observations on `Decision: Cirrus API routes use @cirrus/server toolkit` still match the code. No new decisions this pass, so no graph or sidecar writes.

## Remains (human checks, not part of the gate)
- `yarn dev`: `/api/catalog` shows 6 tours and 17 gear items.
- After deploy: `curl -sI https://cirrus-tours.vercel.app/api/catalog` shows `s-maxage`.
- Gate H2: does Vercel keep the original path after the `/api/(.*)` to `/api` rewrite? Check `/api/catalog` and the two-segment `/api/tours/<slug>`.
- The orchestrator still owns `yarn workspace @cirrus/db db:seed --expect-noop` from T10.

## Ask first
- Nothing.

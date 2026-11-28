STATUS: DONE

# T02 verify: Web API entry, Vercel config, /api/health

I did not change any source file. This step wrote only this handoff, a memory-graph observation and its `confidence.jsonl` row.

## Commands I ran (all exit 0)
- `yarn install --frozen-lockfile`: already up to date, and `yarn.lock` is not in `git status`.
- `yarn build --force`: 4/4 tasks, 0 cached. `@cirrus/db` and `@cirrus/server` build before `@cirrus/web`. `web` now depends on both, so turbo's `^build` orders them.
- `yarn check-types --force`: 4/4 tasks, 0 cached.
- `yarn lint`: 2/2 tasks (the apps; `packages/*` have no lint script).
- `yarn test`: web 4 tests pass and server 45 tests pass.
- `yarn workspace @cirrus/web test`, run directly: 2 files, 4 tests pass. It does not depend on turbo's cache.
- `lint` and `test` were turbo cache hits when I ran them. I did not re-run them with `--force`. The direct web test run covers the new tests.

## Acceptance criteria
- **Tests in item 4 exist and pass.**
  - `apps/web/api/routes/health.test.ts` covers the 200 body, and a 503 body with no `secret-host` or `refused` text. It mocks `@cirrus/db` with `vi.mock` and silences `console.error`.
  - `apps/web/api/index.test.ts` covers the JSON 404 (`error.code === 'NOT_FOUND'`, string `message`, JSON content type) and the 405 with `Allow: GET`.
- **`yarn build` builds db and server before web:** met, as above.
- **Root `check-types`, `lint` and `test` pass:** met.

## Contract and standards
- **Scope items 1–7 are in place:**
  - Both apps have `@cirrus/db: *`, `@cirrus/server: *` and `vitest ^5.1.2`, the same version as `packages/server`. `apps/web` has `"test": "vitest run"`.
  - `pingDb()` is in `packages/db/src/health.ts` (`select 1` through `getDb().execute(sql...)`). It is exported from `packages/db/src/index.ts` with one line.
  - `api/index.ts` exports `GET/POST/PUT/PATCH/DELETE = (request) => router.handle(request)`. `api/routes/index.ts` exports `routes: Array<(router: Router) => void>`. `api/routes/health.ts` registers `GET /api/health`.
  - `vercel.json` has `buildCommand: turbo run build`, `regions: ["sin1"]` and the two specified rewrites.
  - `vite.config.ts` has `apiDevPlugin()` from `@cirrus/server/vite`.
  - The tsconfig `include` has `"api"`, and `eslint.config.js` has an `api/**/*.ts` block with `globals.node`.
- **No leak of error detail:** `/api/health` logs the error with `console.error` and returns a fixed body. Both responses send `cache-control: no-store`.
- **No `src/` import of `api/`:** nothing under `src/` imports from `api/`. The task only states this as a requirement and I did not run a separate grep.
- **No secrets:** I did not touch any `.env*` file.

## Diff review findings (no blockers)
1. **`check-types` has no `^build` dependency (orchestrator decision).** `turbo.json` `check-types` depends only on `^check-types`, and `web` and `admin` read `@cirrus/db` and `@cirrus/server` through their `dist` types. A clean checkout that runs `check-types` before `build` would fail to resolve them. The required verification order builds first, so it passes. `turbo.json` is outside T02's ownership, so I left it. Adding `^build` to the `check-types` task fixes it.
2. **Working tree holds other tracks' changes.** `apps/admin` has `api/`, `vercel.json`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js` and a `test` script. That is T03's work and I did not review it. T01's `package.json` and `turbo.json` changes and the server tests are also present.
3. **Minor:** `health.test.ts` imports `GET` from `../index.js`, so it exercises the full router rather than `registerHealth` alone. That is fine, and it makes the 200 and 503 tests integration-level.

## Not verified (human checks, not part of the gate)
- `yarn workspace @cirrus/web dev` with `.env.local`: `curl localhost:5173/api/health`, `curl localhost:5173/api/nope`, and `/tours/x` serving the SPA. I did not start a dev server or call any URL. The `apiDevPlugin` has no tests and was only type-checked and built.
- Gate H2: whether Vercel passes the original path (not `/api`) in `request.url` after the rewrite. If it passes `/api`, the fallback in the task notes applies: pass the original path in a query parameter in the rewrite.
- The real database connection. `pingDb` is only tested against a mock.

## Graph
- I added 3 observations to `Decision: Cirrus API routes use @cirrus/server toolkit`: the API entry structure, the health route and its response contract, and the `check-types` gap. I updated its row in `confidence.jsonl` (still `V`, new `src` entries and note).
- No entity was created or deleted, so no near-duplicate check was needed.

## Ask first
- Nothing for `Memory Model`, `Graph Legend` or `Playbook`.
- Adding `^build` to the turbo `check-types` task needs the user's approval (see finding 1).

## What remains
- The human checks above.
- No `docs/planning/AUTONOMOUS-DECISIONS.md` entry was needed, because nothing was undecided.

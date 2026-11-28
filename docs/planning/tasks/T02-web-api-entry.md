---
id: T02
title: Web API entry point, Vercel config and /api/health
phase: 0-foundation
depends_on: [T01]
gates: []
locks: []
executor: claude
size: S
---
# T02 — Web API entry

## Goal
Make `apps/web` serve `/api/*` from a single Vercel Function, both locally (`yarn dev`) and on Vercel, and prove
the database is reachable from it.

This task runs as the Claude track of a session whose Codex track is [T03](T03-admin-api-entry.md) (the same
setup for `apps/admin`). Codex runs after you and copies your structure, so use exactly the file names below. Do
not write any `apps/admin` file other than `apps/admin/package.json`.

## Ownership
- `apps/web/api/**` (new)
- `apps/web/vercel.json`, `apps/web/vite.config.ts`, `apps/web/tsconfig.json`, `apps/web/eslint.config.js`,
  `apps/web/package.json`
- `apps/admin/package.json`: dependencies only (item 1), no scripts
- `packages/db/src/health.ts` (new) and `packages/db/src/index.ts` (one export line)
- `yarn.lock` (through `yarn workspace … add` and `yarn install` only)

No schema changes. `apps/web/.env.example` already exists; do not touch any `.env*` file.

## Scope
1. **Dependencies.**
   - Add `"@cirrus/db": "*"` and `"@cirrus/server": "*"` to `apps/web/package.json`, and `vitest` as a dev
     dependency at the version `packages/server` uses. Add `"test": "vitest run"` to its scripts.
   - Add the same two dependencies and the `vitest` dev dependency to `apps/admin/package.json`, so the Codex track
     never has to install anything. Do **not** add a `test` script there; T03 adds it together with its tests.
   - Run `yarn install`.
2. **DB ping.** Add `pingDb(): Promise<void>` in `packages/db/src/health.ts`. It runs `select 1` through `getDb()`
   and throws when that fails. Export it from `packages/db/src/index.ts`.
3. **API files.**
   - `apps/web/api/index.ts` builds the router from `api/routes/index.ts` and exports
     `GET/POST/PUT/PATCH/DELETE = (request: Request) => router.handle(request)`.
   - `apps/web/api/routes/index.ts` is the registry: an exported array `routes` of `(router) => void` registrars.
   - `apps/web/api/routes/health.ts` serves `GET /api/health`. It awaits `pingDb()` and returns
     `{ ok: true, db: "ok" }`. On failure it returns `503 { ok: false, db: "unavailable" }`, with no error detail
     in the response.
4. **Tests** (Vitest, no network, no database: mock `@cirrus/db` with `vi.mock`):
   - `apps/web/api/routes/health.test.ts`: 200 body when `pingDb` resolves; 503 body when it rejects, and the error
     message does not appear in the response.
   - `apps/web/api/index.test.ts`: `GET /api/nope` returns a JSON 404 in the context.md error shape;
     `POST /api/health` returns 405 with `Allow: GET`.
5. **`apps/web/vercel.json`:**
   - add `"buildCommand": "turbo run build"`
   - set the rewrites to `[{ "source": "/api/(.*)", "destination": "/api" }, { "source": "/((?!api/).*)",
     "destination": "/index.html" }]`
   - keep `regions: ["sin1"]`
6. Add `apiDevPlugin()` from `@cirrus/server/vite` to the plugins in `apps/web/vite.config.ts`.
7. **TypeScript and lint.**
   - Add `"api"` to `include` in `apps/web/tsconfig.json`, so `check-types` and `build` type-check it. Do not add a
     second tsconfig.
   - In `apps/web/eslint.config.js`, add a block for `api/**/*.ts` with Node globals (`globals.node`).
   - Nothing under `src/` imports from `api/`.

## Out of scope
- Any real feature route.
- Any `apps/admin` file except the dependencies in `apps/admin/package.json` (that is T03, the Codex track).
- Starting a dev server or calling a URL. The checks that need `yarn dev` or a deployment are human checks, listed
  below; do not report them as done.

## Notes
- The rewrite to `/api` makes Vercel invoke `api/index.ts` for every `/api/*` path. The router must therefore
  route on `new URL(request.url).pathname`, which holds the original path. Gate H2 confirms this on the first
  deployment. If Vercel hands the function the rewritten path instead, pass the original path through a query
  parameter in the rewrite and document it.
- With the root directory set to `apps/web`, Vercel installs dependencies at the repo root, so `turbo` resolves.

## Acceptance criteria
- [ ] The tests in item 4 exist and pass.
- [ ] `yarn build` at the root builds `@cirrus/db` and `@cirrus/server` before `@cirrus/web`.
- [ ] Root `check-types`, `lint` and `test` pass.

Human checks after the run (not part of the gate):
- `apps/web/.env.local` set from `.env.example`, then `yarn workspace @cirrus/web dev`:
  `curl localhost:5173/api/health` returns `{"ok":true,"db":"ok"}`; `curl localhost:5173/api/nope` returns a JSON
  404; `/tours/x` still serves the SPA.
- After merge and deploy: gate H2.

## Verification
Run each command from the repo root; every one must exit 0.

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

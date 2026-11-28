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

## Scope
1. Add the dependencies `"@cirrus/db": "*"` and `"@cirrus/server": "*"` to `apps/web/package.json`, plus
   `@types/node` if it is missing.
2. Create the API files:
   - `apps/web/api/index.ts` builds the router from `api/routes/index.ts` and exports
     `GET/POST/PUT/PATCH/DELETE = (request: Request) => router.handle(request)`.
   - `apps/web/api/routes/index.ts` is the registry: an array of `(router) => void` registrars.
   - `apps/web/api/routes/health.ts` serves `GET /api/health`. It runs `select 1` through `getDb()` and returns
     `{ ok: true, db: "ok" }`. On failure it returns `503 { ok: false, db: "unavailable" }`, with no error detail
     in the response.
3. Update `apps/web/vercel.json`:
   - add `"buildCommand": "turbo run build"`
   - set the rewrites to `[{ "source": "/api/(.*)", "destination": "/api" }, { "source": "/((?!api/).*)",
     "destination": "/index.html" }]`
   - keep `regions: ["sin1"]`
4. Add `apiDevPlugin()` to the plugins in `apps/web/vite.config.ts`.
5. TypeScript and lint:
   - `api/` is type-checked: add it to `include`, or add a `tsconfig.api.json` that `check-types` also runs.
   - ESLint applies Node globals to `api/**`.
   - Nothing under `src/` imports from `api/`.
6. Add `apps/web/.env.example` listing `DATABASE_URL` with a comment saying it is the Neon connection string for local
   runs. `.env.local` is already ignored.

## Out of scope
Any real feature route.

## Notes
- The rewrite to `/api` makes Vercel invoke `api/index.ts` for every `/api/*` path. The router must therefore
  route on `new URL(request.url).pathname`, which holds the original path. Confirm this on the first preview
  deployment (gate H2). If Vercel hands the function the rewritten path instead, pass the original path through a
  query parameter in the rewrite and document it.
- With the root directory set to `apps/web`, Vercel installs dependencies at the repo root, so `turbo` resolves.

## Acceptance criteria
- [ ] `yarn workspace @cirrus/web dev`, then `curl localhost:5173/api/health`, returns `{"ok":true,"db":"ok"}`
      with `.env.local` set. Without it, the request returns 503.
- [ ] `/api/nope` returns a JSON 404, and `/tours/x` still serves the SPA.
- [ ] `yarn build` at the root builds `@cirrus/db` and `@cirrus/server` before `@cirrus/web`.
- [ ] Root `check-types`, `lint` and `test` pass.

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
yarn workspace @cirrus/web dev &  # then:
curl -s localhost:5173/api/health; curl -s -o /dev/null -w '%{http_code}\n' localhost:5173/api/nope
```
After merge: gate H2.

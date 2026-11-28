---
id: T03
title: Admin API entry point, Vercel config and /api/health
phase: 0-foundation
depends_on: [T01]
gates: []
locks: []
executor: codex
size: S
---
# T03 — Admin API entry

## Goal
Give `apps/admin` the same `/api/*` setup that the Claude track (T02) has just built for `apps/web`, with an
`/api/admin` namespace that stays closed until auth (T05) exists.

You run after the Claude track. Read what it wrote and mirror it: `apps/web/api/**`, `apps/web/vercel.json`,
`apps/web/vite.config.ts`, `apps/web/tsconfig.json`, `apps/web/eslint.config.js`. Use the same file names, helpers
and style. `@cirrus/server`, `@cirrus/db` (with `pingDb`) and `vitest` are already installed and already listed in
`apps/admin/package.json`. Do not run `yarn add` or `yarn install`.

## File allowlist
You may create or change only these files:

- `apps/admin/api/index.ts`
- `apps/admin/api/routes/index.ts`
- `apps/admin/api/routes/health.ts`
- `apps/admin/api/routes/health.test.ts`
- `apps/admin/api/index.test.ts`
- `apps/admin/vercel.json`
- `apps/admin/vite.config.ts`
- `apps/admin/tsconfig.json`
- `apps/admin/eslint.config.js`
- `apps/admin/package.json` (add the `"test": "vitest run"` script only; do not change dependencies)

## Scope
1. **Entry and health.** Same as `apps/web`: `api/index.ts` exports `GET/POST/PUT/PATCH/DELETE`, and
   `api/routes/health.ts` serves `GET /api/health` with `{ ok: true, db: "ok" }` or `503 { ok: false, db:
   "unavailable" }`.
2. **Two route groups** in `api/routes/index.ts`:
   - `publicRoutes`: only `/api/health` for now (T05 adds `/api/auth/*` here).
   - `adminRoutes`: mounted under `/api/admin`, empty for now.
   - In `api/index.ts`, register `router.use('/api/admin', authNotConfigured)`, where the guard throws
     `HttpError(503, 'AUTH_NOT_CONFIGURED', 'Admin sign-in is not set up yet.')`. Mark the line with
     `// T05: replace with requireSession`. No `/api/admin/*` path is ever reachable without this guard.
3. **`apps/admin/vercel.json`:**
   - add `"buildCommand": "turbo run build"`, keep `regions: ["sin1"]`
   - the same two rewrites as `apps/web/vercel.json`
   - keep the existing `X-Robots-Tag: noindex, nofollow` header for `/(.*)`, and add `Cache-Control: no-store` for
     `/api/(.*)`
4. **Vite, TypeScript, lint.** Add `apiDevPlugin()` to `apps/admin/vite.config.ts`, keeping `server.port: 5174`
   and `preview.port: 4174`. Add `"api"` to `include` in `tsconfig.json`. Add the `api/**/*.ts` Node-globals block to
   `eslint.config.js`.
5. **Tests** (mock `@cirrus/db` with `vi.mock`, no network, no database):
   - `api/routes/health.test.ts`: 200 when `pingDb` resolves, 503 without error detail when it rejects.
   - `api/index.test.ts`: `GET /api/admin/anything` returns 503 with code `AUTH_NOT_CONFIGURED` in the context.md
     error shape; `GET /api/nope` returns a JSON 404.
6. Add `"test": "vitest run"` to the `scripts` in `apps/admin/package.json`.

## Out of scope
- Any file not in the allowlist, including everything under `apps/web/**`, `packages/**` and `yarn.lock`.
- Auth (T05). Starting a dev server or calling a URL.
- If something you need is missing (a helper, a dependency), stop and report it instead of working around it.

## Acceptance criteria
- [ ] The tests in item 5 exist and pass.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

Human checks after the run (not part of the gate):
- `apps/admin/.env.local` set from `.env.example`, then `yarn workspace @cirrus/admin dev`:
  `curl localhost:5174/api/health` returns `{"ok":true,"db":"ok"}`, and `curl localhost:5174/api/admin/anything`
  returns 503 `AUTH_NOT_CONFIGURED`.
- After merge and deploy: gate H2 (admin half).

## Verification
Run each command from the repo root; every one must exit 0.

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

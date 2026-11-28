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
The same setup as T02, for `apps/admin`. Read [T02](T02-web-api-entry.md); every step applies, with these
differences:

1. Paths are under `apps/admin/`. The dev server runs on port 5174.
2. Keep the existing `X-Robots-Tag` header in `apps/admin/vercel.json`, and add
   `Cache-Control: no-store` for `/api/(.*)`.
3. Register the routes in two groups:
   - `api/routes/index.ts` exports `publicRoutes`, which holds only `/api/health` and later `/api/auth/*` from T05.
   - It also exports `adminRoutes`, mounted under `/api/admin`. Leave a clearly marked spot where T05 adds
     `router.use('/api/admin', requireSession)`. Until T05 lands, `/api/admin/*` returns
     `503 { error: { code: "AUTH_NOT_CONFIGURED" } }`, so no admin route is ever reachable without auth.

## Acceptance criteria
- [ ] `curl localhost:5174/api/health` returns `{"ok":true,"db":"ok"}` with `.env.local` set.
- [ ] `curl localhost:5174/api/admin/anything` returns 503 `AUTH_NOT_CONFIGURED`.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
As for T02, with port 5174. After merge: gate H2.

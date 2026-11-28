---
id: T01
title: packages/server — router, errors, validation, Vite dev plugin, Vitest
phase: 0-foundation
depends_on: []
gates: []
locks: []
executor: claude
size: M
---
# T01 — `@cirrus/server`

## Goal
Build a small shared toolkit that every API route in both apps uses, so all routes handle errors, validation and
local development the same way. Set up Vitest across the monorepo.

## Ownership
Files this task may create or change:

- `packages/server/**` (new package)
- `turbo.json` (the new `test` task only)
- `package.json` at the repo root (the `test` script only)
- `yarn.lock` (through `yarn workspace @cirrus/server add …` and `yarn install` only; never edit it by hand)

No schema changes. Nothing under `apps/**` or `packages/db/**`.

## Scope
1. Create `packages/server` (`@cirrus/server`). It is private, ESM, and built to `dist/` with `tsc`, using the same
   setup as `packages/db` (`exports` map, `build`, `dev`, `check-types` scripts, `module: NodeNext`). Run
   `yarn install` afterwards so the workspace is linked into `node_modules/@cirrus/server`; T02 and T03 rely on it.
2. **Router.** `createRouter()` returns an object with `get/post/put/patch/delete(path, handler)` and
   `handle(request): Promise<Response>`.
   - Paths use `:param` segments, for example `/api/orders/:code`.
   - A handler receives `{ request, url, params }` and returns a `Response` or a JSON-serialisable value. A value
     becomes `200` JSON.
   - An unknown path returns `404 NOT_FOUND`. A known path with the wrong method returns `405 METHOD_NOT_ALLOWED`
     with an `Allow` header.
   - `router.use(prefix, middleware)` runs a guard before every handler under that prefix, in registration order.
     A guard either returns nothing (continue) or throws an `HttpError`. T03 and T05 use it for `/api/admin`.
3. **Errors.**
   - `class HttpError(status, code, message, fields?)` and `json(data, init?)`.
   - The router turns a thrown `HttpError` into the error shape defined in `docs/planning/context.md` → API
     contract.
   - Any other thrown error becomes `500 INTERNAL_ERROR` with a generic message. It is logged with
     `console.error`, stack included but request body excluded.
4. **Validation.** `readJson(request, schema, { maxBytes = 32_768 })`, using zod.
   - Throws `415 UNSUPPORTED_MEDIA_TYPE` when the content type is not JSON.
   - Throws `413 PAYLOAD_TOO_LARGE` when the body exceeds `maxBytes`.
   - Throws `400 INVALID_JSON` when the body does not parse.
   - Throws `422 VALIDATION_FAILED` when the schema rejects the body. `fields` maps each dotted path to its first
     issue message.
   - `readQuery(url, schema)` does the same for query strings (`422` only).
5. **Vite dev plugin.** Export `apiDevPlugin({ entry = 'api/index.ts' })` from the `@cirrus/server/vite` subpath,
   so production code never imports `vite`. `vite` is a peer/dev dependency of `@cirrus/server`, at the version
   already used by the apps.
   - In `configureServer`, add middleware for `/api/`. It loads the entry with `server.ssrLoadModule`, so edits
     hot-reload, builds a web `Request` from the Node request (method, headers, body stream, full URL), calls the
     module's export named after the method, and streams the `Response` back. A missing export returns the router's
     405 shape.
   - Before the first request, load every variable from the app's env files with `loadEnv(mode, root, '')` into
     `process.env`. Leave variables that are already set untouched.
6. **Vitest.**
   - Add `vitest` as a dev dependency of `packages/server`.
   - Add a `test` task to `turbo.json` (`dependsOn: ["^build"]`, no outputs).
   - Add `"test": "turbo run test"` to the root `package.json`.
   - Each package with tests gets `"test": "vitest run"`.
7. Write unit tests for the router (matching, params, 404/405 with `Allow`, error mapping, a non-`HttpError` becoming
   500 without leaking the message, middleware order) and for `readJson` and `readQuery` (every error status above,
   plus the happy path).

## Out of scope
- App wiring (T02, T03), the database (T04), auth (T05), email (T06), rate limiting (T70).
- No `.env*` files: the agent cannot write them.

## Notes
- Use the zod major version that `yarn workspace @cirrus/server add zod` installs, and follow its current API.
  Re-export `z` from `@cirrus/server`, so every package uses the same instance.
- Keep the router dependency-free and under ~150 lines. Do not pull in a web framework.

## Acceptance criteria
- [ ] `@cirrus/server` builds and exports `createRouter`, `HttpError`, `json`, `readJson`, `readQuery` and `z`.
      The `@cirrus/server/vite` subpath exports `apiDevPlugin`.
- [ ] Error responses match the shape in context.md exactly.
- [ ] `yarn test` at the root runs the new tests through turbo, and they pass.
- [ ] Root `yarn build`, `yarn check-types` and `yarn lint` pass.

## Verification
Run each command from the repo root; every one must exit 0.

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

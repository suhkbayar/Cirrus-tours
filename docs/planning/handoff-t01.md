STATUS: DONE

# T01 verify: `@cirrus/server`

## Commands (run by me, from the repo root)
| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0, "Already up-to-date" |
| `yarn build` | exit 0, 4/4 tasks. `@cirrus/server:build` ran `tsc -p tsconfig.build.json` |
| `yarn check-types` | exit 0, 4/4 tasks |
| `yarn lint` | exit 0, 2/2 tasks (web and admin only) |
| `yarn test` | exit 0, turbo task `@cirrus/server:test` |
| `yarn workspace @cirrus/server test` | exit 0, run directly, so not turbo-cached: 2 files, 45 tests passed (router 29, validation 16) |

Turbo reported cache hits for build, check-types, lint and test. I also ran the server tests directly to confirm they are not just replayed logs.

## Acceptance criteria
- **Exports.** `src/index.ts` exports `createRouter`, `HttpError`, `json`, `errorResponse`, `readJson`, `readQuery` and `z`. `package.json` `exports` has `.` and `./vite`. `dist/vite.{js,d.ts}` exists. Only `dist/vite.js` mentions `vite`, so production code never imports it. Met.
- **Error shape.** `http.ts` `errorResponse` produces `{error:{code,message,fields?}}`, omits `fields` when empty and sets `cache-control: no-store`. This matches the API contract in `context.md` lines 97-99. Met.
- **`yarn test` at the root runs through turbo and passes.** The root `package.json` has `"test": "turbo run test"`. `turbo.json` has a `test` task with `dependsOn: ["^build"]` and `outputs: []`. Met.
- **Root build, check-types and lint pass.** Met. Note that lint only covers the apps, because `packages/*` have no `lint` script. This matches `packages/db`.

## Scope items
- **Router.** `router.ts` is 116 lines with no dependencies, under the ~150-line limit. It has:
  - the `get/post/put/patch/delete/use/handle` methods;
  - `:param` matching with URL-decoding, where a malformed escape gives 404;
  - 404 `NOT_FOUND` and 405 `METHOD_NOT_ALLOWED` with an `Allow` header;
  - guards that run in registration order, before route lookup, and match on a segment-aware prefix.
- **Errors.** A non-`HttpError` becomes 500 `INTERNAL_ERROR` with a generic message. `console.error` receives the error object (stack included). The request body is not logged.
- **Validation.** `readJson` and `readQuery` match the task: 415, 413 (by header and by stream), 400 `INVALID_JSON`, 422 with dotted-path `fields` holding the first issue message, and the `(root)` key. The default `maxBytes` is 32_768.
- **Vite plugin.** `vite.ts` has `apiDevPlugin({entry='api/index.ts', prefix='/api'})`. It loads the entry through `ssrLoadModule` and builds a web `Request` from the Node request. It calls the export named after the method and streams the `Response` back. A missing export returns 405. It runs `loadEnv(mode, envDir ?? root, '')` and does not overwrite variables that are already set. `vite` is an optional peer dependency and a dev dependency (`^7.3.6`).
- **Vitest.** `vitest ^5.1.2` is a dev dependency. `packages/server` has `"test": "vitest run"`. Vitest's defaults found the tests, so no config file was needed. `tsconfig.build.json` keeps tests out of `dist`.
- **Ownership.** `git status` shows only `package.json` and `turbo.json` modified, plus the two new test files. `yarn.lock`, `apps/**` and `packages/db/**` are untouched.

## Diff review: findings (no code changed by me)
1. **Minor: dev plugin 405 has no `Allow` header.** The task says a missing export returns "the router's 405 shape". The body matches, but `vite.ts` does not set `Allow`. The task does not require the header here, and it is dev-only. Can be fixed later.
2. **Minor: `vite.ts` has no tests.** The task does not require them. It was checked only by type-check and build, and I did not run a dev server. Its runtime behaviour (env loading, body streaming, hot reload) is unverified.
3. **Nit: formatting in `validation.test.ts` line 6.** `body: string | null,headers` is missing a space. There is no linter on `packages/*`, so nothing flags it.
4. **Deviation from the spec shape, harmless.** `RouteContext` also carries `locals`, and `HttpError` takes an optional fifth `headers` argument. The 405 `Allow` header needs the second. Both are additive. The earlier track recorded no decision for this. I did not create `AUTONOMOUS-DECISIONS.md`, since nothing was undecided in this step.
5. **Behaviour to remember for T03 and T05.** Guards run before route lookup, so a guard answers unknown paths under its prefix instead of a 404. This is intended and tested. A router test also covers it.
6. **Review coverage.** I read all of `router.ts`, `http.ts`, `validation.ts`, `vite.ts`, `index.ts`, `package.json` and `validation.test.ts` in full. I did not read `router.test.ts` line by line. I relied on its 29 passing tests plus the earlier summary of what they cover.

## Graph
- Created the entity `Decision: Cirrus API routes use @cirrus/server toolkit`. There were no Cirrus entities before, so there was no duplicate.
- Appended its row (conf `V`, 90d) to `confidence.jsonl` in the same step.

## What remains
Nothing blocks T01. Everything is uncommitted. The orchestrator can run the per-locale gate and commit.

## Ask first
None.

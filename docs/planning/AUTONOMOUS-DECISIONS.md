## How are the db tests kept out of the `tsc` build output?
- Options: (a) `exclude` in `packages/db/tsconfig.json`; (b) a new `tsconfig.build.json` used by the `build` script.
- Chosen: (a), `exclude: ["src/test/**", "src/**/*.test.ts"]`.
- Reason: `tsconfig.build.json` is not in T04's ownership list. The cost is that `check-types` (`tsc --noEmit`) does not type-check the tests either. Reversible by adding the build tsconfig later.
- Files: packages/db/tsconfig.json

## Which vitest version does `packages/db` use?
- Options: `vitest@^5.1.2` (same range as `packages/server`); a newer or older range.
- Chosen: `vitest@^5.1.2`.
- Reason: the task says the same version as `packages/server`. The same range reuses the existing `yarn.lock` entry, so the lockfile did not change.
- Files: packages/db/package.json, yarn.lock

## How does `afterResponse` behave outside Vercel, and on rejection? (T06)
- Options: call `waitUntil` always (it silently does nothing outside Vercel, so the promise is not awaited); detect the Vercel request context and otherwise await; let rejections propagate.
- Chosen: detect the context through `Symbol.for("@vercel/request-context")` (the symbol `@vercel/functions` reads). On Vercel use `waitUntil`; otherwise, or if it throws, await the promise. Rejections are always swallowed, so no unhandled rejection escapes. `sendEmail`'s `to` accepts `string | string[]`.
- Reason: the task says "outside Vercel it simply awaits". The installed `waitUntil` is a silent no-op there. Callers who need the error catch it before passing the promise in. Both choices are reversible.
- Files: packages/email/src/after-response.ts, packages/email/src/send.ts

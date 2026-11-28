STATUS: DONE

# T06 verify: `@cirrus/email`

Verified by a separate agent (not the author). I changed no source files.

## Commands (from the repo root, run by me)
- `yarn install --frozen-lockfile`: exit 0 ("Already up-to-date").
- `yarn build`, `yarn check-types`, `yarn lint`, `yarn test`: all exit 0. Turbo replayed them from cache ("FULL TURBO"), so I also ran the package directly.
- Direct, in `packages/email`:
  - `yarn build`: exit 0. `dist/` holds `after-response`, `errors`, `escape`, `index`, `layout` and `send` (`.js` and `.d.ts`), with no test files.
  - `yarn check-types`: exit 0. It type-checks the tests, because `tsconfig.build.json` excludes `src/**/*.test.ts` and `tsconfig.json` does not.
  - `yarn test`: 4 files, 20 tests passed.

## Acceptance criteria
1. **Without a key, `sendEmail` resolves `{ id: "dev" }` and logs no addresses: met.** `send.ts` lines 25-30 return before `new Resend` is reached. `send.test.ts` asserts the `Resend` constructor and `send` are never called. It also asserts one log call, exactly `[email:dev] subject="Hello there" to=2 recipients`, with no `@`. A single string recipient counts as 1.
2. **User-supplied strings pass through `escapeHtml` in the layout helpers: met.** `layout.ts` escapes `preheader`, `heading`, `footerText` and `logoUrl`, and uses `escapeHtml(options.logoUrl)` for the `src` attribute. `bodyHtml` is trusted, as the task says. Tests cover `<script>` in all three text fields and an attribute-breakout `logoUrl`.
3. **Root `build`, `check-types`, `lint` and `test` pass: met** (see above).

## Scope items
- **Package shape: met.** The package is private, ESM and built with `tsc` to `dist/`, with `build`, `dev`, `check-types` and `test` scripts. It uses resend `^6.41.0`, `@vercel/functions` `^3.12.0` and vitest `^5.1.2`.
- **`EmailError`: met.**
  - Provider `{ error }` becomes `EmailError` with a generic message plus `error.name` only.
  - A thrown error becomes `EmailError("Email provider request failed")` with no `cause`.
  - A missing `data.id` becomes `EmailError`, and so does a missing `EMAIL_FROM`.
  - The tests assert that no `@` appears in the message and that `cause` is undefined.
- **`renderLayout`: met.** It is table-based and inline-styled. It uses `#0f2236`, `#1f6fb2` and `#f4f7fa`, system fonts only, `role="presentation"`, an `mso-hide` preheader, and no images except `logoUrl`.
- **`afterResponse`: met.** I confirmed the context symbol in `node_modules/@vercel/functions/get-context.js` line 25: `Symbol.for("@vercel/request-context")`. `afterResponse` uses `waitUntil` only when that context exists. Otherwise, or if `waitUntil` throws, it awaits. Rejections are always swallowed. The decision is recorded in `AUTONOMOUS-DECISIONS.md`.
- **No `.env*` files, README documents `RESEND_API_KEY` and `EMAIL_FROM`: met.**
- **Ownership: met.** The new package is under `packages/email/**`. The `yarn.lock` changes are `resend`, `@vercel/functions` and their transitive dependencies. The shared entries for `cross-spawn`, `path-key` and `zod` only gained extra version ranges. The other modified files in `git status` belong to T01, T02 and T04 and are not T06's.

## Review findings (none blocking)
1. **Logo alt text.** `layout.ts` line 27 renders the logo with `alt=""`. The plan said "alt text". For a decorative logo above an `<h1>` that is acceptable, but it gives no fallback text when images are blocked in Outlook.
2. **Subject in the dev log.** The dev log line includes the subject. Later templates (T23, T33) should not put customer names or addresses in subjects if that log is shipped anywhere. This is not a problem in T06.
3. **Package lint.** `packages/*` have no `lint` script, so root `yarn lint` does not lint the email code. This is the same as `@cirrus/server`.
4. **Unplanned export.** The package also exports `LAYOUT_COLORS`. This is harmless, and the previous agent mentioned it.
5. **No test for `waitUntil`'s own no-op.** `afterResponse` mocks `@vercel/functions` and the context symbol, so a future change to how `@vercel/functions` finds its context would not fail a test. The symbol was verified by reading the installed version.

## Not verified
- A real Resend send, and rendering in real Gmail or Outlook.
- `afterResponse` on a deployed Vercel function.

## For the human
- Set `RESEND_API_KEY` and `EMAIL_FROM` (form `Cirrus Tours <noreply@domain>`) in Vercel (gate H3). Verify the sender domain in Resend.

## Graph
- Created `Decision: Cirrus email package (@cirrus/email)` and added its row to `confidence.jsonl` (`conf: V`, `on: 2026-11-28`, `verify: 90d`). A search for "Cirrus" found only the server and db decisions, so there was no near-duplicate.

## Ask first
Nothing.

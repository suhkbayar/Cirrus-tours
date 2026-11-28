---
id: T06
title: packages/email — transactional email with a dev fallback
phase: 0-foundation
depends_on: [T01]
gates: [D2]
locks: []
executor: claude
size: S
---
# T06 — `@cirrus/email`

## Goal
Give every feature one way to send transactional email, so later features can send mail without each wiring up
the provider.

## Ownership
- `packages/email/**` (new package)
- `yarn.lock` (through `yarn workspace @cirrus/email add …` and `yarn install` only)

No schema changes. Nothing under `apps/**`, `packages/db/**` or `packages/server/**`.

## Scope
1. Create `packages/email` (`@cirrus/email`), built like `@cirrus/server` (private, ESM, `tsc` to `dist/`,
   `build`/`dev`/`check-types`/`test` scripts), using Resend (D2, resolved). Run `yarn install` afterwards.
2. Export `sendEmail({ to, subject, html, text, replyTo? }): Promise<{ id: string }>`.
   - It sends from `EMAIL_FROM`.
   - When `RESEND_API_KEY` is unset, it does not call the provider. It logs one line instead:
     `[email:dev] subject="…" to=<n recipients>`, with no addresses. It returns `{ id: "dev" }`.
   - Provider errors are thrown as `EmailError` (exported). Its message never contains recipient addresses.
     Callers decide whether to swallow it.
3. Export `escapeHtml` and `renderLayout({ preheader, heading, bodyHtml, footerText, logoUrl? })`.
   - `renderLayout` returns simple, table-based, inline-styled HTML in the site's colours (navy `#0f2236`,
     blue `#1f6fb2`, paper `#f4f7fa`).
   - `preheader`, `heading` and `footerText` are escaped inside `renderLayout`. `bodyHtml` is trusted HTML that
     callers build with `escapeHtml`.
   - It must render acceptably in Gmail and Outlook. No web fonts and no external images other than `logoUrl`.
4. Export `afterResponse(promise)`. It wraps `waitUntil` from `@vercel/functions`, so emails go out after the HTTP
   response. Outside Vercel it simply awaits.
5. Write tests (Vitest, no network): escaping, the dev fallback (assert the provider is never constructed or
   called, and the log line has no addresses), `EmailError` on a mocked provider failure, and `renderLayout`
   containing the heading and escaped content.

## Out of scope
- The email templates for specific features (T23, T33).
- Real sending, DNS or account setup (gate H3, human).
- No `.env*` files: the agent cannot write them. Document `RESEND_API_KEY` and `EMAIL_FROM` in
  `packages/email/README.md` instead.

## Acceptance criteria
- [ ] Without a key, `sendEmail` resolves `{ id: "dev" }` and logs no addresses.
- [ ] All user-supplied strings pass through `escapeHtml` in the layout helpers.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Run each command from the repo root; every one must exit 0.

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

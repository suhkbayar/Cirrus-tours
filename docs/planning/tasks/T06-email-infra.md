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

## Scope
1. Create `packages/email` (`@cirrus/email`), built like `@cirrus/server`, using the provider chosen in D2. The
   default is Resend.
2. Export `sendEmail({ to, subject, html, text, replyTo? }): Promise<{ id: string }>`.
   - It sends from `EMAIL_FROM`.
   - When `RESEND_API_KEY` is unset, it does not call the provider. It logs one line instead:
     `[email:dev] subject="…" to=<n recipients>`, with no addresses. It returns `{ id: "dev" }`.
   - Provider errors are thrown as `EmailError`. Callers decide whether to swallow them.
3. Export `escapeHtml` and `renderLayout({ preheader, heading, bodyHtml, footerText })`.
   - `renderLayout` returns simple, table-based, inline-styled HTML in the site's colours (navy `#0f2236`,
     blue `#1f6fb2`, paper `#f4f7fa`).
   - It must render acceptably in Gmail and Outlook. No web fonts and no external images other than the logo URL,
     which is passed in.
4. Export `afterResponse(promise)`. It wraps `waitUntil` from `@vercel/functions`, so emails go out after the HTTP
   response. Outside Vercel it simply awaits.
5. Write tests: escaping, the dev fallback (no network call), and `renderLayout` containing the heading and
   escaped content.

## Out of scope
The email templates for specific features (T23, T33).

## Acceptance criteria
- [ ] Without a key, `sendEmail` resolves `{ id: "dev" }` and logs no addresses.
- [ ] All user-supplied strings pass through `escapeHtml` in the layout helpers.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
```

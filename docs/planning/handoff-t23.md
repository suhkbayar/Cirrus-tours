STATUS: DONE

# T23 verify: order confirmation and staff notification emails

Verifier is not the author. I changed no source file. Only this handoff was written. `docs/planning/AUTONOMOUS-DECISIONS.md` already holds the four T23 decisions (lines 446-468), so I added nothing to it.

## Gate commands (run by me from the repo root, each exit 0)

| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0. `yarn.lock` needs no T23 entry for `@cirrus/email`. |
| `yarn build` | exit 0. 5 of 5 tasks successful. |
| `yarn check-types` | exit 0. 8 of 8 tasks successful. |
| `yarn lint` | exit 0. 2 of 2 tasks successful. |
| `yarn test` | exit 0. 8 of 8 tasks successful. server 45, email 20, db 209, admin 256 (5 skipped), web 283. |

Turbo served most of these from cache (7 of 8 for check-types and test). So I also ran the T23 tests uncached with `yarn vitest run server/emails/order.test.ts server/routes/orders.test.ts` in `apps/web`: 2 files, 73 tests, exit 0.

## Rubric

**1. Acceptance criteria (T23)**
- **No `RESEND_API_KEY`: checkout succeeds and logs two `[email:dev]` lines.**
  - `orders.test.ts`, "POST /api/orders: without RESEND_API_KEY".
  - The test stubs the key to `''` and calls the real `sendEmail`.
  - It asserts a 201 and exactly these two lines:
    - `[email:dev] subject="Your Cirrus Tours order CT-ABCD2345" to=1 recipients`
    - `[email:dev] subject="New order CT-ABCD2345 · $22.50" to=2 recipients`
  - It also asserts that no address appears in those lines.
- **Customer-supplied text is escaped in the HTML.**
  - Every customer value goes through `escapeHtml` or `multilineHtml` in `order.ts`: name, email, phone, address, date, notes, item names and bank details.
  - The admin link href is also escaped.
  - Hostile-string tests (`<script>…</script>"><img …>`) cover both emails in `order.test.ts`, including a hostile `adminUrl`.
  - They assert that no raw `<script>` or `<img` and no raw hostile string reaches the HTML.
  - The text version keeps the raw value, which is correct for plain text.
- **Root build, check-types, lint, test pass.** See the table above.

**T23 scope items**
- **Customer email:**
  - Subject is `Your Cirrus Tours order CT-…`.
  - The body has the items with quantity and line totals, the total, and the delivery method.
  - A hotel order shows the address and date. A pickup order says to collect at the Ulaanbaatar office.
  - `bank` shows `bankTransferDetails` with the order code as the payment reference.
  - `card` and `qpay` say "We'll email you a secure payment link shortly."
  - HTML and text versions are both built.
- **Staff email:**
  - It goes to `notifyEmails`, with the subject `New order CT-… · $22.50`.
  - It links to `<adminUrl>/orders?code=CT-…`. The test covers a trailing slash on `adminUrl` and URL-encoding of the code.
- **Sending:**
  - `routes/orders.ts` calls `sendOrderEmails` after `createOrder` succeeds. This goes through `sendAfterResponse` and `afterResponse`.
  - A failed send logs `order email failed code=CT-ABCD2345` only. The test asserts that neither the address nor the provider text is in the log.
  - A `getSettings` failure still returns 201 and logs only the code.
- **Tests:**
  - Inline snapshots cover the card/pickup, bank/hotel and staff pickup/hotel emails.
  - `sendEmail` is called twice, with the customer address and `notifyEmails`.
  - Nothing is sent for validation errors, `PRICE_CHANGED` or a failed `createOrder`.
  - The 201 body is `{orderId, status}` only.
  - Stored line names and prices come from the DB, not the browser, and that is tested.

**2. Contract**
- The `OrderRequest`, `OrderConfirmation` and `SiteSettings` types come from `@cirrus/db/types`. `check-types` passes with `satisfies z.ZodType<OrderRequest>` on the schema.
- The response shape is unchanged.

**3. Standards and conventions**
- API code is under `server/`, not `api/`.
- Relative imports use the `.js` suffix.
- The templates are pure: no DB, no env and no clock.
- Logs carry only the order code, which follows the PII rule.
- Nothing under `packages/**` was touched by T23. `git diff --stat -- packages/email packages/server` is empty. The `packages/db` changes in the tree belong to T20, T30, T50 and others.
- The `apps/web/package.json` change is exactly `"@cirrus/email": "*"`, in alphabetical order.
- The `yarn.lock` diff in the tree (`@vercel/blob`, `@vercel/oidc` and others) comes from other tasks. `--frozen-lockfile` passes.

**4. T33 (Codex track, also in the task files)**
- Both `booking.ts` and `bookings.ts` match the T33 scope. The `booking.ts` helpers all come from `order.ts`, and `order.ts` was not edited by the Codex track.
- The traveller email has the subject `We've received your trip request BK-…`, a trip summary and a "What happens next" block. `replyTo` is `notifyEmails[0]`, and it is left out when none is set.
- A gift request gets "Thanks for planning a gift journey with Cirrus Tours."
- The staff email has the subject `New trip request BK-… · <journey> · <n> travellers` and links to `<adminUrl>/bookings?code=BK-…`.
- Sending uses `sendAfterResponse('booking', …)`, and a failure logs `booking email failed code=…`.
- Tests cover the inbound, outbound and gift snapshots, escaping and recipients. A "without RESEND_API_KEY" test checks for two `[email:dev]` lines and a 201.

## Review findings (none block)
1. **Settings read adds latency.** `getSettings()` is awaited inline before the 201, outside `afterResponse`, so each order and booking pays one extra DB read. Only the sends are deferred. This is acceptable, and it keeps the settings failure path tidy.
2. **T33 email copy.**
   - The gear wish-list shows gear ids (`tent × 1`), not names.
   - The inbound journey shows the tour slug, not the tour name.
   - The staff subject for one traveller reads "1 travellers".
   - The summary comes straight from the request without a DB lookup, which keeps the templates pure.
3. **Subject with free text.** A booking's `destination` (up to 200 characters, trimmed, newlines allowed inside) goes into the staff subject. Resend takes the subject as JSON, so there is no header-injection path here. A single-line normalisation would be harmless later.
4. **Empty `notifyEmails` means one `[email:dev]` line.** In that case the staff email is skipped, so only one line is logged instead of two. The decision is recorded in `AUTONOMOUS-DECISIONS.md`.

## What remains
- **Gate H3:** a human must set `RESEND_API_KEY` and `EMAIL_FROM` in Vercel. Until then real sending is unproven, and the code only logs `[email:dev]` lines.
- **Real inboxes:** the HTML has not been checked in Gmail or Outlook.
- **H2:** Vercel's `/api` path handling after the rewrite is still unchecked. It is not specific to T23.
- **Settings:** `notifyEmails`, `bankTransferDetails` and `adminUrl` must be set in Admin Settings for the full content to appear. Empty values fall back as recorded.

## Pending graph writes (memory graph was unavailable; not written)
Add these observations to `Decision: Cirrus email package (@cirrus/email)`, and update its `confidence.jsonl` row in the same step:
- 2026-12-02 T23 verify: `apps/web/server/emails/order.ts` has the pure builders `buildCustomerEmail` and `buildStaffEmail`, plus `sendOrderEmails`. It also holds the helpers T33 shares: `formatUsd`, `multilineHtml`, `adminLink`, `paragraphHtml`, `labelledHtml`, `EMAIL_FOOTER`, `OutgoingEmail` and `sendAfterResponse(kind, code, emails)`.
- `routes/orders.ts` reads `getSettings()` after `createOrder`, then calls `sendOrderEmails` in a try/catch. A failure logs only `order email failed code=CT-…`, and the 201 body is unchanged.
- Empty `notifyEmails` skips the staff email. Empty `bankTransferDetails` says the details will follow. Empty `adminUrl` omits the link.
- `apps/web` depends on `@cirrus/email`. The T23 tests are `order.test.ts` and `orders.test.ts`, 73 tests together. There is an unmocked `[email:dev]` test: two lines when the key is unset.
- T33 `booking.ts` and `bookings.ts` follow the same pattern. `replyTo` is `notifyEmails[0]`. Gear and journey show ids and slugs, not names.
- Gate H3 is still open. The HTML has not been checked in a real mail client.

Also add the T23 verify result to `Decision: Cirrus API routes use @cirrus/server toolkit`: `POST /api/orders` sends two emails after the order is stored, and `POST /api/bookings` does the same.

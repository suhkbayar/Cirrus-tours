STATUS: DONE

# T21 verify: checkout calls the real orders API

Verifier did not change source files. Only this file was written. (T21 decisions were already in `docs/planning/AUTONOMOUS-DECISIONS.md`, lines 259-289, 6 entries in the required format.)

## Commands (run from repo root)

| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0, "Already up-to-date" |
| `yarn build` | exit 0, 5/5 tasks (Turbo cache hit) |
| `yarn check-types` | 7/7 tasks successful (Turbo cache hit) |
| `yarn lint` | 2/2 tasks successful (Turbo cache hit) |
| `yarn test` | 7/7 tasks; `@cirrus/web` 15 files, 180 tests pass (the real-DB `catalog.size` test also ran: 16,010 bytes) |

The build, check-types and lint results were Turbo cache hits. Turbo keys the cache on the inputs, so they reflect the current tree.

## Rubric

1. **Acceptance criteria**
   - Real `CT-…` code on success: MET in code. `placeOrder` POSTs `/api/orders` and returns `{orderId, status}` only on 201 with a string `orderId` and `status === 'pending_payment'` (`apps/web/src/api/orders.ts:12-22`). `Checkout.tsx` shows `Order {state.order.orderId} placed` (line 116). That the row exists in the database is NOT verified: it needs a live DB and a browser.
   - Each error case shows the specified UI: MET in code and logic tests; NOT verified in a browser.
     - `VALIDATION_FAILED`: `FieldError` `<p id="checkout-<name>-error">`, `aria-invalid` and `aria-describedby` via `inputProps` (`Checkout.tsx:62-66, 160-216`). The summary error stays. The effect focuses the first invalid field in page order (`:52-59`), otherwise the summary.
     - `PRICE_CHANGED`: `await refresh()`, then `editing` with a `role="alert"` notice in the summary `<aside>` above the order lines (`:93-96, 152`). Form values survive because the inputs are uncontrolled and `delivery` and `payment` are state. The Pay button recomputes the total.
     - `ITEM_UNAVAILABLE`: `setGearQuantity(id, 0)` for each reported id, plus the notice "No longer available, removed from your cart: …" (`:98-101`). The empty-cart branch renders the notice too (`:135`).
     - Network error or 5xx: `RETRY_MESSAGE` is "We couldn't place your order. Please check your connection and try again." (`checkout-errors.ts:10`), shown as the summary error. Unknown 4xx and non-`ApiError` take the same path.
   - Root build, check-types, lint and test pass: MET (above).
   - Scope item 3, delete the stub's delay and TODO: MET. `grep TODO|setTimeout|900` in `apps/web/src/api/` only hits test data and a test title.
2. **Contract** (the server's `POST /api/orders` in `apps/web/server/routes/orders.ts`): honoured.
   - It returns 201 `{orderId, status}`. It returns 422 `ITEM_UNAVAILABLE` with `items.N` field keys (line 88-91), 409 `PRICE_CHANGED` (line 100), and 422 `VALIDATION_FAILED` with dotted `contact.*`, `delivery.*` and `notes` paths.
   - `FIELD_BY_PATH` in `checkout-errors.ts` maps exactly those paths. `items.N` is resolved against the lines in the order they were sent.
   - The server requires a phone of 5-40 characters (lines 52-57). The checkout phone input is now `required` and has no "Optional" tag, which matches.
   - `OrderRequest` and `OrderConfirmation` come from `@cirrus/db/types`.
3. **Standards / conventions**
   - Ownership: the task allows `client.ts`, `orders.ts`, `Checkout.tsx` and new tests. `checkout-errors.ts` and its test are new files outside that list. The reason is recorded in `AUTONOMOUS-DECISIONS.md` (the lint rule `react-refresh/only-export-components` blocks pure helpers in a component file, and node-only vitest can't render React). I judge this acceptable and reversible.
   - `client.ts` does not import `@cirrus/server`, so no server code reaches the browser bundle. `apiFetch` is shared, with `ApiError` carrying `status`, `code`, `message` and `fields`. It handles an HTML 502, a network failure (status 0), and AbortError, which it rethrows unchanged.
   - No `apps/web/server/**` or `packages/**` change belongs to T21. The diff showed those paths modified, but they come from T20, T30 and T40 and earlier tasks.
   - The stale `Checkout.tsx` diff includes T13's earlier edits (`useCatalog`, `summarizeCart(cart, gear)`, `item.photoUrl`). That is expected.
   - Raw-query counts: not applicable (browser-side change only).
4. **Tests added by T21**: `client.test.ts`, `orders.test.ts` (10 cases: body and URL, 201, no fake delay, 422, 409, offline, and four INVALID_RESPONSE shapes) and `checkout-errors.test.ts` (15). All pass inside the 180.
5. **Diff review.** No blocking findings. Minor observations, none requiring a change for this task:
   - `PRICE_CHANGED` calls `await refresh()`. `/api/catalog` is cached at the CDN (`s-maxage=300`), so the refresh can briefly return stale prices. A refresh failure flips the whole catalog to its error shell, which unmounts the form and loses typed values. Both limits are owned by `catalog.tsx` and are recorded in `AUTONOMOUS-DECISIONS.md`.
   - If the refresh empties the cart, the form values are lost too (recorded).
   - The browser `required` on phone enforces only presence. The server's 5-character minimum and its digits/space/`+-()` regex are surfaced through the server's `VALIDATION_FAILED` message next to the phone input, which is the intended path.
   - The component has no render tests (no jsdom in this repo). The `Checkout.tsx` behaviour is checked by code reading plus the pure-logic tests.
6. **Graph reconcile: NOT DONE.** `mcp__phi-memory__open_nodes` was refused by the policy ("not on the allow list for unattended runs"), so I could not read or write the graph. I did not edit `memory.jsonl` directly, because it may only be written through the MCP. `confidence.jsonl` is unchanged, since no entity was created or changed.

## What remains

- Manual acceptance (needs a live DB and a browser; the orchestrator or the user can do it):
  1. Place an order and confirm the `CT-…` row in the database.
  2. Change a gear price in the database with the cart open, submit, and check that the notice shows, the form values stay and the new total appears.
  3. Deactivate a gear item with the cart open, submit, and check that the item is removed with the explanation.
  4. Submit with a bad phone (`abc`) and check the field error, `aria-invalid` and focus.
  5. Go offline, submit, and check the retry message.
- Graph reconcile, to run in an interactive session or by the orchestrator. Record these:
  - `Decision:` entity for T21. `apiFetch` and `ApiError` in `apps/web/src/api/client.ts` are the shared browser API helper (it takes an `expectStatus` option). T31 and T51 reuse it.
  - Pure error mapping in `apps/web/src/checkout-errors.ts` (`classifyOrderError`, `firstInvalidField`). `Checkout.tsx` stays a thin component.
  - The checkout phone field is required to match the server rule.
  - Known `PRICE_CHANGED` refresh limits.
  - Add the matching `confidence.jsonl` rows in the same step.

## Ask first

- Nothing for `Memory Model`, `Graph Legend` or `Playbook`.

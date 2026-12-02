STATUS: DONE

# T20 verify: POST /api/orders with server-side pricing

Verified by a different agent than the author. No source files changed by me.

## Commands (all run by me from the repo root, all exit 0)
- `yarn install --frozen-lockfile`: "Already up-to-date".
- `yarn build`: 5/5 tasks successful (turbo cache hits).
- `yarn check-types`: 7/7 successful (cache hits).
- `yarn lint`: 2/2 successful (cache hits).
- `yarn test`: 7/7 tasks successful. email 20, server 45, web 80 (10 files), db 89 (4 files), admin 71 passed + 5 skipped (the skips are the pre-existing admin staff tests).
  - db was 88 before this task, so the one new DB test ("prices come from the database") ran and passed against the real database.
  - web was 77 in the Claude-track summary, and 80 now. The extra tests come from the T13 Codex track in the same work tree.

## Acceptance criteria
1. **A tampered `expectedTotalCents` or quantity can never store a total that differs from the database prices.** Met.
   - `apps/web/server/routes/orders.ts` lines 82-101 build every line from `getGearByIds` rows (`gear.name`, `gear.priceCents`) and sum them. A mismatch with `expectedTotalCents` throws 409 `PRICE_CHANGED` before `createOrder`.
   - Unknown keys such as `totalCents`, `unitPriceCents` or an item `name` are stripped by zod.
   - `createOrder` also recomputes the stored total itself.
   - Tests: "returns 409 PRICE_CHANGED when the total is off by one cent", "returns 409 when the quantities were tampered with", "never stores a price that came from the browser".
2. **The response never echoes contact details.** Met.
   - The 201 body is only `{orderId, status}`.
   - Errors use the toolkit shape. The tests check that the submitted values are not in the validation body or in the 500 body.
3. **Root build, check-types, lint and test pass.** Met (see above).

## Task scope check
- **Route:** `POST /api/orders` is registered with one line in `routes/index.ts`. The zod rules match the task:
  - `items` 1–30, unique ids, quantity an integer 1–20.
  - `name` ≤ 120, `email` ≤ 254, `phone` 5–40 characters from `[0-9 +\-()]`.
  - `hotel` needs an address of 1–300 characters and a real `YYYY-MM-DD` date that is today or later in Asia/Ulaanbaatar.
  - `payment` is `card | qpay | bank`, `notes` ≤ 2000, `expectedTotalCents` an integer ≥ 0.
- **Contract:** the schema uses `satisfies z.ZodType<OrderRequest>`, and the response is typed as `OrderConfirmation`.
- **Error order:** availability (422 `ITEM_UNAVAILABLE`, `fields["items.<i>"]`) comes before the price check (409). The 409 message is exactly "Some prices have changed. Please review your cart."
- **Tests:** `orders.test.ts` has 20 `it` blocks, and the validation `it.each` expands to more cases. They cover:
  - the happy path, hotel delivery and trimming;
  - every validation failure;
  - a past hotel date and the Ulaanbaatar boundary (fake clock at 2030-01-01T17:00Z);
  - unknown and inactive items, and a price mismatch;
  - 415, 400, 413, a failing `createOrder` (generic 500) and a 405 with `Allow` on `GET`.
- **DB test:** `packages/db/src/orders.test.ts` adds one test with its own `test-t20-*` gear rows. It deletes them in a `finally` and uses the file's existing order cleanup.
- **Ownership:** T20 touched only `orders.ts`, `orders.test.ts`, `routes/index.ts`, `packages/db/src/orders.test.ts` and `AUTONOMOUS-DECISIONS.md`. Nothing else under `packages/**` or `apps/web/api/**`. The other changed files under `apps/web/src/**` belong to the T13 Codex track (its allowlist).
- **Decisions:** five entries were appended to `docs/planning/AUTONOMOUS-DECISIONS.md`.

## Findings (none blocking)
- **Contact details in the server log.** A failing `createOrder` returns a generic 500, but the router's `console.error` may log Drizzle's "Failed query" message, which includes the name, email and phone. It is recorded in AUTONOMOUS-DECISIONS and belongs to T70.
- **`notes` leniency.** A missing `notes` is accepted and stored as `""`, although `OrderRequest.notes` is required in the type. This is recorded and reversible.
- **Untyped DB test.** `packages/db` tests are excluded from `check-types` (known from T04), so the new DB test is checked at runtime only. It passed.
- **Race window.** There is no row lock between `getGearByIds` and `createOrder`. A price change in that window would store the new database price, never a browser price, so criterion 1 still holds. This is acceptable for now.
- **Vercel path.** `POST /api/orders` is a single path under the `/api` rewrite. Gate H2 (Vercel keeping the original path) is still unverified for multi-segment paths, as noted for T02/T12.

## What remains
- **Human:** `curl -s -XPOST localhost:5173/api/orders -H 'content-type: application/json' -d '{"items":[]}'` should return 422. I did not run it, because it needs a dev server.
- **Orchestrator:** `db:seed --expect-noop` was not run (orchestrator-only).

## Memory graph (not updated)
- `mcp__phi-memory__add_observations` was rejected by the unattended-run hook ("not on the allow list"), so the graph is **not** updated. I left `confidence.jsonl` unchanged as well, to avoid a row that doesn't match the graph.
- **Ask first / for the orchestrator:** add these observations to `Decision: Cirrus API routes use @cirrus/server toolkit` and refresh its `confidence.jsonl` row (conf V, with `src` adding `code:apps/web/server/routes/orders.ts` and `code:apps/web/server/routes/orders.test.ts`):
  - T20 verify (DONE, 2026-12-01): `registerOrders` serves `POST /api/orders`. The flow is `readJson` with zod, then `getGearByIds`, then 422 `ITEM_UNAVAILABLE` (checked before price), then 409 `PRICE_CHANGED` if the database total differs from `expectedTotalCents`, then `createOrder` with database names and prices, then 201 `{orderId, status:'pending_payment'}` with no-store and no contact details.
  - Missing `notes` is accepted as `""`. Unknown body keys are stripped. The hotel date is compared with today in Asia/Ulaanbaatar, read per request.
  - Tests: web 80 pass and db 89 pass, including the DB test with its own `test-t20-*` gear rows. The root gates are green.
  - Gap: a failing `createOrder` is a generic 500, but the router's server log may include Drizzle failed-query text with contact parameters (T70).

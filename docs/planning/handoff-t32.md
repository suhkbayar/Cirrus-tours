STATUS: DONE

# T32 verify: admin bookings inbox (Claude track)

Verifier ran every gate itself on the current tree (no source edits). Browser check and Vercel path check remain for the orchestrator (see "What remains").

## Gate commands (all exit 0, run by the verifier)
| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | "Already up-to-date", ok |
| `yarn workspace @cirrus/db test` | 7 files, 209/209 pass against the real DB (fresh run, 80 s) |
| `yarn build` | 5/5 tasks ok |
| `yarn check-types` | 7/7 tasks ok |
| `yarn lint` | 2/2 tasks ok |
| `yarn test` | exit 0: server 45, db 209, email 20, admin 193 pass + 5 skipped, web 230 |

The 5 skipped admin tests are in `server/routes/staff.test.ts` (14 tests | 5 skipped). Per the T05 memory entry, the last-owner tests skip themselves when a non-test active owner exists in the pre-launch DB. Not a T32 problem.

## Acceptance criteria
1. **A planner submission appears under "New"**: met by code and tests. `createBooking` stores status `new` (db test "stores a booking with a BK- code and the new status"). `GET /api/admin/bookings?status=new` goes through `listBookings`, and the page's default tab is New. Not seen in a browser.
2. **Confirming reduces seats left on the web**: met by design. `updateBooking` adds `adults + children` to `departures.seats_taken` in the same `db.batch`. The catalog derives `seatsLeft = max(0, capacity - seatsTaken)` (`packages/db/src/catalog.ts:48,67`). The cache window is the T12 `s-maxage=300`. Not seen end to end on a deployment.
3. **Root build, check-types, lint, test pass**: yes (table above).

## Scope items
- **Transitions** (`packages/db/src/bookings.ts:25`): `BOOKING_TRANSITIONS` is exactly new→contacted|confirmed|cancelled, contacted→confirmed|cancelled, confirmed→cancelled, cancelled→new. A disallowed change throws `BookingTransitionError('INVALID_TRANSITION')`. A same-status patch is a no-op that leaves the status trail and seats alone. Both match the task.
- **Seat accounting**: one `db.batch` (one transaction) with the seat UPDATE first, then the booking UPDATE guarded by `status = from`. The seat UPDATE has `EXISTS (… FOR UPDATE)` on the booking row, so a concurrent change makes both statements match nothing and the caller gets `INVALID_TRANSITION`. Over-capacity trips `departures_seats_taken_check`, the batch rolls back, and `namesSeatsCheck` walks the cause chain to throw `DEPARTURE_FULL` (409). Leaving `confirmed` uses `greatest(seats_taken - n, 0)`. A booking without a departure, or whose departure was deleted, changes status only. No schema change was needed (the CHECK already exists). The diff confirms T32 added no schema or migration files. The schema, `0004_T30`, `0005_T50` and `reviews` changes in the tree belong to T30 and T50.
- **Admin API** (`apps/admin/server/routes/bookings.ts`, under `server/`, not `api/`): GET list returns `{items, nextCursor, counts}` via `readQuery(bookingListQuerySchema)`. GET `:code` returns 404 `BOOKING_NOT_FOUND`. PATCH uses `readJson(bookingUpdateSchema)`, passes `currentUser(context).id`, and maps `BookingTransitionError` to 409 with its code. All responses are `no-store`. `registerBookings` is in `adminRoutes` before `registerOrders`, so the shared `/api/admin` session guard applies.
- **UI** (`apps/admin/src/pages/Bookings.tsx`, 393 lines): tabs New, Contacted, Confirmed and Cancelled with counts. The empty text is exact ("No bookings with this status yet."). Cards show "BK-… · received 2 h ago", the name, the title (tour, "Outbound: …" or "Custom: …"), date or "Flexible", travellers, email and phone, the quoted message, and interest and gear chips (gear shown as name × qty). The status buttons come from the transition mirror, and cancelling asks `window.confirm`. "Reply on WhatsApp" only shows with a usable phone (`wa.me/<digits>?text=…` with the reference). "Reply by email" is a mailto with the reference in the subject. Staff notes save on blur only if the text changed, with Saving…/Saved/error states (`role="status"`, `aria-live="polite"`). `DEPARTURE_FULL` gives a clear toast. Load more through the cursor, with a stale-request guard (`requestId`).
- **Shared files** `App.tsx` and `Layout.tsx`: the T32 lines are only the `bookings` route and the `Inbox` nav item above Orders. The rest of those diffs, `routes/index.ts`, `main.tsx` and `package.json` (dnd-kit), belong to other tasks (T40, T42, T50).

## Tests (evidence)
- `packages/db/src/bookings.test.ts`: covers every allowed pair (`it.each`), every refused pair, the no-op same status, the notes-only patch, seat add and subtract, balanced confirm→cancel→reopen→confirm, over capacity with nothing changed, an exact fit, no departure, a deleted departure, a drifted counter staying ≥ 0, and a concurrent last-seat confirmation. The tests use unique emails and delete only the recorded ids. The concurrency test passed in this run.
- `apps/admin/server/routes/bookings.test.ts`: 12 cases with a stubbed DB (counted from the `it`/`it.each` lines). Covers 401, query and cursor 422, 404, user id forwarded, 409 for both codes, 422 on a bad body, and a safe 500.
- `apps/admin/src/lib/bookings.test.ts`: helpers (the transition table, link encoding, a missing phone, relative-time boundaries).

## Review findings (non-blocking, no code edited)
1. After a status change `load()` reloads only the first page, so extra pages loaded through "Load more" collapse back to page one. Minor UX.
2. Cancel confirmation uses `window.confirm`, while T40/T42 added a shared `ConfirmDialog` component. Consistency only.
3. The tabs use `role="tab"` without a `tabpanel` or arrow-key handling. Minor a11y.
4. `BOOKING_TRANSITIONS` is duplicated in the SPA and the DB module. The DB test pins the DB table to the task text, but nothing ties the SPA mirror to it. A drift would only change which buttons show, because the server decides.
5. The concurrency guarantee (`EXISTS … FOR UPDATE` in an UPDATE) was only exercised by one test against the real DB. Neon HTTP gives no interactive transactions, so this design was chosen deliberately and recorded.
6. No `accepts a booking for a past or full departure` check at creation: `createBooking` still ignores seats (its comment says T32 owns seat logic, and the seats are enforced only at confirm). Acceptable per the task.

## Decisions
The five T32 entries are in `docs/planning/AUTONOMOUS-DECISIONS.md` (lines 380 to 404): same-status no-op, where the transition table lives, full-departure detection via the CHECK, `greatest(...)` on un-confirm, and the custom booking title. All use the required format.

## What remains
- Browser check (orchestrator): the Bookings page renders, a planner submission shows under New, confirming reduces seats left on the web after the 300 s cache window.
- Gate H2: `/api/admin/bookings/:code` has two segments after `/api`, so it relies on Vercel keeping the original path after the rewrite. T05 observed `/api/auth/*` working on the deployment, so this is likely fine, but it is unchecked for this route.
- The mock-up `docs/site 2/admin.html` is unreadable, so button and label wording follows the task text.

## Pending graph writes (memory graph unavailable this run)
- Add to `Decision: Cirrus db schema modules and DB test harness` (or a new `Decision: Cirrus bookings` if none exists; check first with `open_nodes`): T32 verify DONE. `updateBooking` does transitions via `BOOKING_TRANSITIONS` and one `db.batch` of seat UPDATE (`EXISTS … FOR UPDATE` on the booking row) then booking UPDATE guarded by `status = from`. Errors: `BookingTransitionError` with `INVALID_TRANSITION` or `DEPARTURE_FULL` (the latter detected from `departures_seats_taken_check` through the cause chain), mapped to 409 by `apps/admin/server/routes/bookings.ts`. Un-confirm uses `greatest(seats_taken - n, 0)`. Same-status patch is a no-op. SPA mirrors the table in `apps/admin/src/lib/bookings.ts`. Test counts: db 209, admin 193 + 5 skipped (staff last-owner skips), web 230, server 45, email 20.
- Convention to record: a booking whose departure was deleted (`departure_id` null) changes status only. Seats are enforced at confirm time, not at `createBooking`.
- Open: H2 for `/api/admin/bookings/:code` unverified on Vercel. Browser check of the page not done.
- Confidence sidecar: update the matching row(s) in `confidence.jsonl` in the same step as the graph write.

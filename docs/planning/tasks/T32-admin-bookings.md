---
id: T32
title: Admin bookings inbox
phase: 3-bookings
depends_on: [T05, T30]
gates: []
locks: []
executor: codex
size: M
---
# T32 — Admin bookings

## Goal
Implement the "Bookings" screen from `docs/site 2/admin.html`, where staff triage and answer trip requests.

## Ownership
Claude track of session T32 (T31 is the Codex track).
- `packages/db/src/bookings.ts` and `packages/db/src/bookings.test.ts` (transitions and seat accounting)
- `apps/admin/server/routes/bookings.ts` and `bookings.test.ts` (new), `apps/admin/server/routes/index.ts`
- `apps/admin/src/pages/Bookings.tsx` (new), `apps/admin/src/App.tsx`, `apps/admin/src/components/Layout.tsx`
  (the Bookings item above Orders), `apps/admin/src/lib/bookings.ts` and its tests (new)

API code goes under `server/`, never `api/` (context.md → API architecture). No schema changes. Nothing under `apps/web/**` (T31 owns the planner in this session).

## Scope
1. **Seat accounting.** Done inside `updateBooking`, in one batch.
   - When a booking with a `departure_id` becomes `confirmed`, add `adults + children` to that departure's
     `seats_taken`. If that exceeds capacity, return `409 DEPARTURE_FULL`.
   - When a booking leaves `confirmed`, subtract the same number.
   - Allowed transitions:
     - `new → contacted | confirmed | cancelled`
     - `contacted → confirmed | cancelled`
     - `confirmed → cancelled`
     - `cancelled → new` (reopen)
2. **Admin API.**
   - `GET /api/admin/bookings?status&cursor` returns `{ items, nextCursor, counts }`.
   - `GET /api/admin/bookings/:code`.
   - `PATCH /api/admin/bookings/:code { status?, staffNotes? }`.
3. **UI.** Add a Bookings sidebar item, placed above Orders. Match the mock-up:
   - Status tabs with counts: New, Contacted, Confirmed, Cancelled. Empty tab: "No bookings with this status yet."
   - **Cards:**
     - Header: "BK-… · received 2 h ago", then the name, then the tour (or "Custom: …" / "Outbound: <destination>").
     - Details: date (or "Flexible"), travellers, email, phone.
     - The quoted message.
     - Interests and gear as small chips.
   - **Card actions:**
     - Status control that offers valid transitions only.
     - "Reply on WhatsApp", linking to `https://wa.me/<digits>?text=<greeting with the reference>`. Show it only
       when there is a phone number.
     - "Reply by email" (mailto with the reference in the subject).
     - Staff notes textarea, saved on blur, with a "Saved" indicator.
4. **Tests.** Transitions and seat accounting, including over-capacity and un-confirming.

## Acceptance criteria
- [ ] A planner submission appears under "New".
- [ ] Confirming a booking on a departure reduces seats left on the web, after the cache window.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn workspace @cirrus/db test
yarn build
yarn check-types
yarn lint
yarn test
```

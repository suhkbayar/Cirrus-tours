---
id: T31
title: The trip planner sends a booking request
phase: 3-bookings
depends_on: [T13, T30]
gates: []
locks: []
executor: codex
size: M
---
# T31 — Planner submission

## Goal
The planner's final step sends the brief to Cirrus Tours. Today it can only copy or download it, or open a mailto.

## File allowlist
Codex track of session T32. You may create or change only these files:

- `apps/web/src/Planner.tsx`
- `apps/web/src/api/bookings.ts` (new, using `apiFetch` from T21) and `apps/web/src/api/bookings.test.ts`
- `apps/web/src/lib/planner-booking.ts` and `planner-booking.test.ts` (new, optional: building the request body)

The API exists since T30 (`POST /api/bookings`). Do not run yarn or install packages. Anything outside this list is out of scope: report it instead.

## Scope
1. **Contact form.** In the "brief" step of `Planner.tsx`, add a "Your details" form above the brief:
   - name (required) and email (required)
   - phone / WhatsApp (optional, but required when the preferred channel needs it)
   - preferred channel (Email, WhatsApp, Phone) as segmented buttons in the style of the existing planner controls
2. **Send.** The primary action is "Send to Cirrus Tours". It posts to `/api/bookings` through `apiFetch` (T21)
   with:
   - direction, `tourSlug`, `departureId` (T14), destination
   - dates and the flexible flag
   - adults and children, interests, notes, gift
   - gear as `{ id, quantity }`
   - contact
3. **Success state.** It replaces the brief actions with "Request sent", the `BK-…` reference, and "We'll reply by
   <channel> soon."
   - Keep "Download brief" available.
   - Move focus to the heading and announce the result through the existing `aria-live` status.
4. **Errors.** Same mapping as T21. On `VALIDATION_FAILED`, focus the first invalid field.
5. **Existing actions.** Copy, Download and the mailto draft stay as secondary actions.
6. **Gift.** For a gift brief (`?gift=yes`), label the contact block "Your details (the gift giver)".

## Acceptance criteria
- [ ] A submission creates a booking in the database with the right tour, departure, dates and party size.
- [ ] Inbound with a tour, inbound custom, outbound, gift, and flexible dates each produce a valid booking.
- [ ] Keyboard-only users can complete and send the form. Errors are announced.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Same session gate as T32:

```
yarn install --frozen-lockfile
yarn workspace @cirrus/db test
yarn build
yarn check-types
yarn lint
yarn test
```

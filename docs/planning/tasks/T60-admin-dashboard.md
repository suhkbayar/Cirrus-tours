---
id: T60
title: Admin dashboard and sidebar badges
phase: 6-dashboard
depends_on: [T22, T32, T40, T52]
gates: []
locks: []
executor: codex
size: M
---
# T60 — Dashboard

## Goal
Build the Dashboard from `docs/site 2/admin.html`: what needs attention today, at a glance.

## Scope
1. **`GET /api/admin/dashboard`.** Runs at most 4 queries in parallel and returns:
   - **KPIs**, each with a label, value and delta text:
     - new bookings in the last 7 days, against the previous 7
     - orders awaiting payment
     - revenue from paid and fulfilled orders this calendar month (Asia/Ulaanbaatar time), in cents
     - reviews pending
   - `newBookings`: the 5 most recent with status `new`. Each has code, name, country if known, tour, date,
     party size and received-ago.
   - `pendingReviews`: the 3 most recent.
   - `nextDepartures`: the next 5 departures of published tours, with tour name, date, `seats_taken` and
     capacity.
2. **`GET /api/admin/badges`** returns `{ bookingsNew, ordersPending, reviewsPending }`. The sidebar shows these
   as badges. Refresh them on window focus and every 60 s while the tab is visible.
3. **UI**, following the mock-up:
   - Greeting "Good morning/afternoon/evening, <first name>", by the browser's local time, and today's date.
   - "View site ↗" (`siteUrl` setting) and "+ New tour" (the T41 dialog).
   - The KPI row.
   - "New bookings" with "See all →", "Reviews waiting for you" with "Moderate →" and inline Approve/Hide, and
     "Next departures" with filled/capacity bars.
4. **Tests.** The KPI maths, including the month boundary in Ulaanbaatar time, and the badge counts.

## Acceptance criteria
- [ ] The numbers match the Bookings, Orders and Reviews tabs on the current data.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
```

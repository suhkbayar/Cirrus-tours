---
id: T14
title: Web shows tour prices and upcoming departures
phase: 1-catalog
depends_on: [T13]
gates: []
locks: []
executor: codex
size: S
---
# T14 — Tour prices and departures on the web

## Goal
Travellers can see a starting price and the scheduled departures for a tour, and can request a departure.

## Scope
1. **Tour cards.** `TourCard` shows "From $X" (using `formatPrice`) when `priceFromCents` is set. Place it next to
   the duration chip, in the same style.
2. **Tour detail.** Add a "Departures" section after the itinerary.
   - It lists the upcoming departures: date (`en-GB`, like the planner), price per person, and seats left. Show
     "Fully booked" at 0 and "Last seats" at 3 or fewer.
   - Each departure with seats has a "Request this departure" link to `/plan?tour=<slug>&departure=<id>`.
   - With no departures, show "Private dates on request" and a link to `/plan?tour=<slug>`.
3. **Planner.** The planner reads `departure` from the query.
   - When it matches the tour, pre-fill the date range from `start_date` to `start_date + days - 1`.
   - Show the departure as a removable chip.
   - Keep `departureId` in state for T31.

## Acceptance criteria
- [ ] With a departure added in the database (SQL or the admin, once available), the card, the detail page and
      the planner pre-fill all work.
- [ ] Nothing changes for tours without a price or departures.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
```

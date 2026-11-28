---
id: T13
title: Web reads tours and gear from the API
phase: 1-catalog
depends_on: [T11, T12]
gates: []
locks: []
executor: codex
size: L
---
# T13 — Web catalog from API

## Goal
`apps/web` renders tours and gear from `/api/catalog` instead of the static arrays, so admin edits reach the site.
Visible behaviour and design stay the same.

## Scope
1. **Provider.** Add `src/catalog.tsx` with `CatalogProvider` and `useCatalog()`.
   - It fetches `/api/catalog` once at app start and exposes `{ tours, gear, refresh() }`.
   - While loading, it renders the existing page shell with a lightweight placeholder. Do not render a blank
     screen; reuse the page hero layout.
   - On failure, it shows a friendly retry message.
   - Wrap `App` in it, in `main.tsx`.
2. **Replace static usage.** Every place that reads `tours` or `gear` reads `useCatalog()` instead:
   - `Home.tsx`, `TravelPages.tsx`, `Planner.tsx`, `Chat.tsx`, `DestinationMap.tsx`, `ItineraryGallery.tsx`,
     `Site.tsx`
   - `components/Gear*.tsx`, `Marketplace.tsx`, `Checkout.tsx`
   - Functions that took the global arrays take them as arguments instead: `recommendGear(gear, …)`, and the
     chat's `reply(input, tours)`.
3. **The cart.** `gear-cart.ts` validates `sessionStorage` against the static `gear` at module load, so that load
   must change:
   - Load the raw saved quantities without validation.
   - Validate them against the catalog in `summarizeCart(cart, gear)` and when the catalog arrives.
   - Drop ids that are no longer active.
4. **Photos.**
   - `PhotoImage` takes `{ url, alt }`.
   - The static `photos` map stays for non-tour imagery (heroes, stories). Give it a helper that produces
     `{ url, alt }`.
5. **Derived lists.**
   - `giftTours` becomes a list of slugs, resolved against the catalog. Missing slugs are skipped.
   - `stories[].tour` links render only when that tour exists in the catalog.
6. **Clean up.**
   - Delete the `tours` array from `travel.ts` and the `gear` array from `gear.ts`. Keep the types, `regions`
     (with photos and descriptions), `seasons`, `lengths`, `stories`, `questions` and the helpers.
   - Tour-detail routes for an unknown slug show the existing not-found page.
7. **Dev fallback.** None. The site requires the API. Document `yarn dev` with `.env.local` in the PR.

## Out of scope
New UI such as prices and departures (T14). The checkout API call (T21).

## Acceptance criteria
- [ ] Every page renders the same as before with the seeded database. Compare screenshots of the Home, Tours, a tour
      detail, Marketplace, the Planner (all three steps), Gift and Chat pages, before and after.
- [ ] `grep -rn "tours\b\|gear\b" apps/web/src` shows no import of the deleted arrays.
- [ ] A cart saved before the change still restores after a reload.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
yarn workspace @cirrus/web dev   # click through every route listed above
```

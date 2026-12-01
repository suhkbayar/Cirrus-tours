---
id: T51
title: Web review form and approved reviews
phase: 5-reviews
depends_on: [T13, T50]
gates: []
locks: []
executor: codex
size: M
---
# T51 — Reviews on the web

## Goal
Tour pages show what past travellers say, and invite new reviews.

## File allowlist
Codex track of session T43. You may create or change only these files:

- `apps/web/src/Site.tsx` (`TourCard` rating), `apps/web/src/TravelPages.tsx` (the reviews section)
- `apps/web/src/components/reviews/**` (new)
- `apps/web/src/api/reviews.ts` and `apps/web/src/api/reviews.test.ts` (new, using `apiFetch` from T21)

The API exists since T50. Do not run yarn or install packages. Anything outside this list is out of scope: report it instead.

## Scope
1. **Tour card.** Show "★ 4.8 (12)" when `rating` is set, styled quietly next to the duration chip.
2. **Tour detail: "Traveller reviews" section.**
   - The average stars and count.
   - The approved reviews: name, a country flag emoji from `countryCode`, trip month as "Aug 2026", and the text,
     clamped to 6 lines with "Read more".
   - "Show more", using the cursor.
   - With no reviews: "Be the first to review this journey."
3. **"Write a review" dialog.**
   - Fields: name, country (a select built from `Intl.DisplayNames`), month travelled, star rating (a radio group
     with a keyboard-accessible star UI), review text with a character counter, and an optional email ("only used
     if we have a question").
   - Submit through `apiFetch`. Show inline errors as in T21.
   - Success: "Thank you! Your review will appear once our team has checked it."
4. **Accessibility.** The stars are a radio group with labels "1 star" … "5 stars". The dialog traps focus and
   restores it when closed.

## Acceptance criteria
- [ ] A submitted review does not appear until it is approved in the admin (T52). After approval it appears, within
      the cache window.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Same session gate as T43:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

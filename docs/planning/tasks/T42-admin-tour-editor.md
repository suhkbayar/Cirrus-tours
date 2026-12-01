---
id: T42
title: Admin tour editor
phase: 4-tours-admin
depends_on: [T41]
gates: []
locks: []
executor: codex
size: L
---
# T42 — Tour editor

## Goal
Build the tour editor from `docs/site 2/admin.html` at `/tours/:id`. Read the mock-up's editor section first; its
layout, labels and order are the spec for the UI.

## Ownership
Claude track of session T42 (T52 is the Codex track).
- `apps/admin/src/pages/TourEditor.tsx` (new), `apps/admin/src/components/tour-editor/**` (new),
  `apps/admin/src/lib/tour-editor.ts` and its tests (new), `apps/admin/src/App.tsx` (the `/tours/:id` route)
- `apps/admin/package.json` and `yarn.lock`: add `@dnd-kit/core`, `@dnd-kit/sortable` and `@dnd-kit/utilities`
  with `yarn workspace @cirrus/admin add`, at the versions `apps/web/package.json` uses
- Reuse `ConfirmDialog` from T41.

No API or schema changes: everything this task needs exists since T40. If an endpoint is missing something, stop
and report it. T52 owns `Layout.tsx` and the reviews files in this session.

## Scope
1. **Header.**
   - A back arrow to `/tours`.
   - A save-state label: "All changes saved", "Unsaved changes" or "Saving…".
   - The English title, a status pill, a Preview toggle and "Save changes".
   - "Publish" or "Unpublish".
2. **Basics.** Name, type, timing and introduction, each with **EN / MN** tabs.
   - An empty MN field shows the mock-up's "missing" hint.
   - Region select, Difficulty (Easy / Moderate / Challenging), Max group, Days and Seasons (multi-select).
3. **Photos.** Show the current photos read-only, with the cover marked. T43 adds upload and reorder.
4. **Pricing.** "Price from (USD)". Store it as cents; show and enter dollars.
5. **Itinerary · N days.**
   - Day cards with a drag handle and up/down buttons.
   - Fields: days label, title and description (EN/MN), place, overnight, distance/drive time, meals (checkboxes)
     and a photo picker from the tour's photos.
   - "+ Add day" and remove, with confirmation.
   - Use `@dnd-kit/core` and `@dnd-kit/sortable`; add them to admin with the versions the web already uses.
6. **Inclusions.** Included (✓) and excluded (✕) items, with EN/MN text. "+ Add item".
7. **Available dates.**
   - A departures table: start, capacity, seats left (read-only), price, and an optional note.
   - "+ Add departure", inline edit and delete.
   - These call the departure endpoints directly, not the tour `PUT`.
8. **Live preview panel.** A card styled like the web's tour card and detail summary: status, region, title,
   subtitle, days, difficulty, group size, "from $price", and the itinerary headings.
   - Show "EN 92% · MN 40%" completeness and the photo count.
9. **Saving.**
   - `PUT` with `updatedAt`.
   - On `409 STALE_TOUR`, show a dialog offering Reload. Do not overwrite.
   - On `422`, show the field errors in place and scroll to the first one.
   - Guard against unsaved changes with `beforeunload` and the react-router blocker.
10. **Publishing.** "Publish" saves first, then publishes. On `NOT_PUBLISHABLE`, show the missing fields as a
    checklist.

## Acceptance criteria
- [ ] Each seeded tour can be opened, edited in EN and MN, reordered, saved, published and unpublished. The changes
      appear on the web's `/api/catalog`.
- [ ] Leaving with unsaved changes prompts the user.
- [ ] The editor is fully usable by keyboard, including reordering with the up/down buttons.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verification
Each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

---
id: T41
title: Admin tours list page
phase: 4-tours-admin
depends_on: [T40]
gates: []
locks: []
executor: codex
size: S
---
# T41 — Tours list

## Goal
Build the "Tours" screen from `docs/site 2/admin.html`.

## Scope
1. **Route `/tours`.**
   - Status tabs: All, Published, Drafts, Archived.
   - A table with these columns:
     - Tour: cover thumbnail, name, and meta "Region · N days".
     - Status badge.
     - Price: "from $X", or "—".
     - Dates: "Next 12 Mar · 3 more", or "No dates".
     - Actions: Edit, Duplicate, Delete.
2. **"+ New tour".** It opens a small dialog (name, region, days), calls `POST /tours`, and navigates to
   `/tours/:id`.
3. **Actions.**
   - Duplicate calls the API, then shows a toast "Tour duplicated" with an "Open" action.
   - Delete opens the confirm dialog from the mock-up ("Delete this tour?"; the body explains it is hidden from the
     site), archives the tour, and shows a toast with **Undo** that calls restore.
4. **Empty state.** As in the mock-up: heading, text, and a "Create your first tour" button.
5. **Shared components.** Build the confirm dialog and toasts as shared admin components
   (`src/components/ConfirmDialog.tsx`, with toasts from the existing `sonner`), so later tasks reuse them.

## Acceptance criteria
- [ ] Every action works against the database. Undo restores an archived tour.
- [ ] Root `build`, `check-types`, `lint` and `test` pass.

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
```

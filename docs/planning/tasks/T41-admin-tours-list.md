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

## File allowlist
Codex track of session T50. You may create or change only these files:

- `apps/admin/src/pages/Tours.tsx` (new) and `apps/admin/src/App.tsx` (replace the `tours` placeholder route)
- `apps/admin/src/components/ConfirmDialog.tsx` and `apps/admin/src/components/NewTourDialog.tsx` (new)
- `apps/admin/src/lib/tours.ts` and `apps/admin/src/lib/tours.test.ts` (new: API calls and pure helpers)

The API exists since T40 (`/api/admin/tours`). Do not run yarn or install packages. Anything outside this list is out of scope: report it instead.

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

## Verification
Same session gate as T50:

```
yarn install --frozen-lockfile
yarn workspace @cirrus/db test
yarn build
yarn check-types
yarn lint
yarn test
```

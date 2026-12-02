STATUS: DONE

Every code-level check holds and all five gate commands pass. The browser-only acceptance checks could not be run in this unattended step, and the memory graph is unavailable by design. Both are listed below under "What remains".

# T42 handoff: admin tour editor (Verify, step 5 of 5)

Verifier: not the author. I changed no source files. My only writes are this file. I found no new T42 decision to add to `AUTONOMOUS-DECISIONS.md`, so I left it untouched. It already holds 7 `(T42)` entries.

## Gate commands (run by me, repo root)
| Command | Result |
|---|---|
| `yarn install --frozen-lockfile` | exit 0, "Already up-to-date" |
| `yarn build` | exit 0, 5/5 tasks. The web and admin bundles trigger Vite's usual >500 kB chunk warning, which is not an error |
| `yarn check-types` | exit 0, 7/7 |
| `yarn lint` | exit 0, 2/2 |
| `yarn test` | exit 0, 7/7. web 214 passed (including the real-DB `catalog.size` test: 8 tours, 17 gear, 16,776 bytes) |

Build, check-types, lint and test were turbo cache hits (`FULL TURBO`). The cache key covers the current sources, so the results describe this tree. I did not force a re-run, because `yarn test --force` would hit the real database again. Uncached, I ran `vitest run src/lib/tour-editor.test.ts src/components/tour-editor` in `apps/admin`: 2 files, 36 tests passed (26 helper tests, 10 server-render smoke tests).

## Rubric
1. **Acceptance criteria** (code evidence; the live checks are under "What remains")
   - **Editor route:** `App.tsx` routes `tours/:id` to `TourEditor`.
   - **Header:** `EditorHeader.tsx` has:
     - the back arrow to `/tours`
     - the save-state label ("All changes saved" / "Unsaved changes" / "Saving…")
     - the English title and a status pill
     - a Preview toggle, shown below `lg` only
     - "Save changes", which is disabled when nothing changed
     - "Publish" or "Unpublish"
   - **Basics and EN/MN:** `LangField.tsx` provides EN/MN tabs with a filled-dot marker. The MN hint reads "Mongolian version missing. The MN site will show English until it’s added." `BasicsSection` covers name, type, timing, introduction, region, difficulty, max group, days and seasons.
   - **Photos and pricing:** Photos are read-only. Pricing is in dollars, converted to cents (`dollarsToCents` rejects a third decimal, negatives and non-numbers with NaN).
   - **Itinerary:**
     - `ItinerarySection` / `DayCard` use `DndContext` with `PointerSensor` and `KeyboardSensor` (`sortableKeyboardCoordinates`).
     - Each day has a drag handle, up/down buttons (disabled at the ends, with `aria-label`s) and remove through `ConfirmDialog`.
     - It also has "+ Add day" and the title "Itinerary · N days".
     - Fields are days label, title and description (EN/MN), place, overnight, distance/drive time, meals checkboxes and a photo select.
   - **Inclusions and departures:**
     - Inclusions has included and excluded lists with EN/MN text.
     - `DeparturesSection` has a table with start, capacity, seats left (read-only), price and note, plus add, inline edit and delete (`ConfirmDialog`).
     - It calls `createDeparture`, `updateDeparture` and `deleteDeparture` directly. Departures are not in the tour `PUT`.
   - **Live preview:** `PreviewPanel` is sticky, has its own EN/MN toggle, and shows the completeness and photo count.
   - **Saving:**
     - `saveTour` is a `PUT` with `updatedAt`.
     - 409 `STALE_TOUR` opens `StaleDialog`, which offers Reload only. Nothing is overwritten.
     - 422 sets the field errors in place and `jumpTo` scrolls to and focuses the first error, switching language tabs if needed.
     - `clientErrors` blocks a bad days, max group or price value before sending.
   - **Unsaved changes:** `beforeunload` is registered only while `dirty`. `useBlocker` is active while dirty, not busy, and the pathname changes. It opens `UnsavedDialog` (Stay is focused by default, Esc means Stay).
   - **Publishing:** `publish` saves first when dirty and stops if that save fails. A `NOT_PUBLISHABLE` response fills `PublishChecklist` (items jump to the field). Unpublish replaces only the tour record, so edits in the draft survive.
   - **Keyboard:** every control is a native `button`, `input`, `select` or `textarea`. Reordering works with the up/down buttons and with Space plus the arrow keys on the handle.
2. **Contract**
   - `TourPayload` matches `tourDocumentSchema` in `packages/db/src/admin-tours.ts`: `updatedAt`, `slug`, `region`, `days`, `seasons`, `difficulty`, `maxGroup`, EN/MN texts, `priceFromCents`, `inclusions`, `itinerary`.
   - New days omit `id`. Empty MN becomes null, and an empty inclusion `textMn` is omitted, as the schema has `textMn` optional but not nullable.
   - Ranges agree with the schema: days 1 to 60, maxGroup 1 to 1000, price at most 100,000,000 cents, and text `maxLength` matches the schema maxima for the day fields.
   - `draftCompleteness` matches the server's `completeness` (rule 11, `admin-tours.ts` lines 330 to 347) line for line, including the rounding.
   - The error codes `STALE_TOUR`, `NOT_PUBLISHABLE`, `VALIDATION_FAILED` and `TOUR_NOT_FOUND` are all handled.
3. **Standards and ownership**
   - New files are only the T42 list: `pages/TourEditor.tsx`, `components/tour-editor/**`, `lib/tour-editor.ts` and its test.
   - `App.tsx`: the `tours/:id` element is the T42 change. The other lines (Orders, Reviews, Tours) belong to T41, T51 and T52.
   - `apps/admin/package.json` has `@dnd-kit/core ^6.3.1`, `@dnd-kit/sortable ^10.0.0` and `@dnd-kit/utilities ^3.2.2`, identical to `apps/web/package.json`. `yarn.lock` has no diff, because those ranges were already locked.
   - `ConfirmDialog` is reused, and T42 did not edit it. It is untracked (T41's), so I could not diff it. I confirmed no T42 file defines it.
   - `main.tsx` is outside the ownership list. The change to a data router (`createBrowserRouter` with one `*` splat route, so the `<Routes>` in `App.tsx` keep working) is recorded in `AUTONOMOUS-DECISIONS.md` ("How to get useBlocker in the admin SPA (T42)"). Check done: `useBlocker` needs a data router.
   - No `api/` files were added (the convention is only `api/index.ts`), and there are no API or schema changes.
   - No raw-query counts are stated in the task.
4. **Commands**: all pass, see the table.
5. **Diff review** (no code changed). I found no blocking issue. Minor, non-blocking:
   1. **Focus after a move at the list end.** After "Move up" or "Move down" takes a day to the first or last place, that button becomes `disabled`, so the browser drops focus and a keyboard user must tab back (`DayCard.tsx` lines 111 to 128). I did not check this in a browser.
   2. **Dialog effect re-runs.** In `UnsavedDialog.tsx` line 22 the effect depends on `onStay`, and the page passes a new arrow function on every render. If the editor re-renders while the dialog is open, focus returns to Stay. This is harmless today, because nothing re-renders in the blocked state.
   3. **Wrong busy label.** `ConfirmDialog` shows "Deleting…" while busy, even for "Remove day". Removal is synchronous, so it never shows.
   4. **Open departure edit.** Departures save on their own and are outside the dirty state, as decided. An open, unsaved departure edit row is not guarded when the user leaves.
   5. **Date near midnight.** `previewModel` and `DeparturesSection` use `new Date().toISOString()` (UTC) for "upcoming" and "Past". Near midnight in a non-UTC zone this can differ by a day from the server's date.
   6. **Duplicated rule.** `draftCompleteness` duplicates the server rule. The code comments say both must change together.
   7. **Bundle size.** The admin bundle is about 523 kB. Code splitting is for a later task.

## What remains (for the orchestrator or a human)
**Not verified here.** These need a browser and the real database, and this step may not touch env files or staging. Only unit tests and server-render smoke tests cover them.
- Opening a seeded tour, editing it in EN and MN, saving, publishing and unpublishing, and seeing the changes in `/api/catalog` on the web.
- The real "unsaved changes" prompt (tab close and in-app navigation).
- A real pointer or keyboard drag, and the focus behaviour in finding 1.
- The mobile Preview/Edit toggle.
- The Vercel deployment of the admin app after the `main.tsx` router change.

## Pending graph writes (memory graph unavailable; apply with the confidence sidecar in the same step)
- **Existing entity:** `Decision: Cirrus admin auth (Better Auth, owner/staff roles)`, the only admin-SPA entity I know. Check for a better fit first. Add this observation:
  - "2026-12-02 T42 verify: admin SPA `main.tsx` uses `createBrowserRouter` with one `*` splat route and `RouterProvider`, needed for `useBlocker`. The tour editor is `pages/TourEditor.tsx` + `components/tour-editor/` + `lib/tour-editor.ts` at `/tours/:id`. Root gates pass; the browser flow is unverified."
  - Then update that entity's `confidence.jsonl` row (`on: 2026-12-02`, src: the three editor files above).
- **New entity** (check for a similar name first): `Decision: Cirrus admin tour editor`. Observations:
  - The draft model uses strings for dollars, days and max group, plus a stable `key` per day and inclusion.
  - `clientErrors` runs before the `PUT`.
  - Departures save through their own endpoints and are outside the dirty state.
  - `draftCompleteness` mirrors server rule 11, so a change to one needs the other.
  - `dnd-kit` versions match the web app.
- **Not changed or asked:** nothing for `Memory Model`, `Graph Legend` or `Playbook`.

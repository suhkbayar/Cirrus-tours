STATUS: DONE

# T43 verify handoff: photo uploads to Vercel Blob (Claude track) and T51 (Codex track)

Verified by a different agent than the one that wrote the code. No source file was changed. Real uploads still wait for H4 (human).

## Commands I ran (all exit 0, from the repo root)
- `yarn install --frozen-lockfile`: Done, lockfile consistent (includes `@vercel/blob` ^2.9.0 in `apps/admin/package.json`).
- `yarn build`: 5 of 5 tasks successful (admin 649 kB JS, web 630 kB JS; only the usual chunk-size warning).
- `yarn check-types`: 7 of 7 tasks successful.
- `yarn lint`: web and admin `eslint .` clean.
- `yarn test`: 7 of 7 tasks successful. Admin: 23 files, 256 passed, 5 skipped (DB tests that skip without their precondition). New or changed files: `uploads.test.ts` 39, `upload-photo.test.ts` 25, `render.test.tsx` 11, `tours.test.ts` 26.
- `yarn workspace @cirrus/web exec vitest run src/api/reviews.test.ts` (T51): 10 passed.

## T43 acceptance criteria
1. **A 4000 px JPEG becomes at most 2400 px and about 1 MB, stored in Blob, shown in the editor and on the web.** Code is in place and the pure parts are tested; the real run needs H4, so it is not checked.
   - `targetSize`: 4000x3000 gives 2400x1800, portrait works, no upscaling (`upload-photo.ts` lines 27-30).
   - `encodeWithinBudget`: quality 0.82, then 0.72, then 0.62 until the file is at most 1,000,000 bytes (lines 70-82). A WebP-less browser gets a clear error (lines 131-135).
   - `PhotoTile` shows the stored URL, and the web reads the same `tour_photos` rows. This could not be checked on a deployment.
   - NOT VERIFIED: `prepareImage` (`createImageBitmap`, canvas, WebP encode) has no automated test, because admin tests run in node.
2. **Reordering changes the cover on the web.** `PhotosSection.onDragEnd` saves with `PUT /photos/order` (optimistic, restored with a toast on failure). Tile index 0 gets the "Cover" badge. Web effect is NOT VERIFIED (needs H4 and a publish).
3. **Without a session the token route returns 401.** Met: `uploads.test.ts` "answers 401 without a session and touches nothing". The `/api/admin` guard runs before route lookup.
4. **Root build, check-types, lint and test pass.** Met, see above.

## Scope checks against the task file
- Token route (`apps/admin/server/routes/uploads.ts`): `handleUpload` from `@vercel/blob/client`; `allowedContentTypes: ['image/webp']`, `maximumSizeInBytes` 8 MB, `addRandomSuffix: true`. Pathname must be `tours/<uuid>/<file>` or `gear/<slug>/<file>`, the file part `[A-Za-z0-9._-]{1,100}` without `..` (`server/lib/upload-target.ts`). The id must exist (404 `TOUR_NOT_FOUND` or `GEAR_NOT_FOUND`). Body must be `type: 'blob.generate-client-token'`, otherwise 422. Covered by tests.
- 503: without `BLOB_READ_WRITE_TOKEN` the token and discard routes throw `HttpError(503, 'UPLOADS_NOT_CONFIGURED')`; the log line names only the variable (`uploads.ts` lines 29-33; test covers that the log has no value).
- The token is never read from a real environment in tests (`vi.stubEnv`, `@vercel/blob` mocked).
- `onUploadCompleted` is not used; the row is created by `POST /tours/:id/photos` from the browser after `upload()` (`uploadPhoto`).
- Narrow photos: "This photo is N px wide. Use a JPG or PNG at least 1600 px wide." (`widthError`, tested at 1599 and 1600). The drop zone text reads "JPG or PNG at least 1600 px wide. We resize and compress automatically."
- Errors: failed upload gives no row (tested). Failed insert calls `/api/admin/uploads/discard`, then rethrows the insert error (tested, also when discard fails too).
- Delete: `DELETE /api/admin/photos/:id` deletes the row first, then the blob only if the URL is on `*.blob.vercel-storage.com` under `tours/` or `gear/` and no `tour_photos` or `gear_items.photoUrl` row uses it. A failed `del()` still answers 200 with `blobDeleted:false`. Tested.
- Editor UI: drop zone with "browse", per-file progress bar with aria-live status, grid with "Cover" badge, dnd-kit pointer and keyboard sensors, EN and MN alt text saved on blur, "✕" with `ConfirmDialog`.
- API code is under `server/`, nothing in `api/`. Nothing under `apps/web/**` was changed for T43. `registerUploads` is registered before `registerTours` (`routes/index.ts`), and the old delete route is gone from `tours.ts` (comment at line 148), so there is a single matching route.
- Ownership: the removal from `tours.ts` / `tours.test.ts` touches T40-owned files; it is recorded in `AUTONOMOUS-DECISIONS.md` ("Where does `DELETE /api/admin/photos/:id` live now? (T43)"). All five T43 decisions are recorded there.

## T51 (Codex track) checks
- Files: `apps/web/src/api/reviews.ts` + `.test.ts`, `apps/web/src/components/reviews/` (`ReviewsSection.tsx`, `ReviewDialog.tsx`, `countries.ts`, `reviews.css`), `Site.tsx`, `TravelPages.tsx`. All are inside the allowlist. The working tree also holds earlier tasks' uncommitted edits in `Site.tsx` and `TravelPages.tsx` (catalog, departures), so I could not separate T51's hunks by diff alone; the T51 parts (rating chip, `ReviewsSection`) are clearly within the allowlist.
- Tour card shows "★ 4.8 (12)" when `tour.rating` is set. Detail page has "Traveller reviews", average and count, name, flag, "Aug 2026" style month (`Intl en short`), 6-line clamp with "Read more" (CSS plus a measured overflow check), "Show more" via cursor with de-duplication, and "Be the first to review this journey."
- Dialog: native `<dialog>.showModal()` gives the focus trap; focus returns to the opener on close. Fields: name, country select, month, 1-5 star radio group labelled "1 star" ... "5 stars", text counter, optional email "only used if we have a question". Success text matches the task exactly. Server `REVIEW_INVALID` fields are shown inline.
- `listReviews` validates the response shape; `createReview` uses `apiFetch` with `expectStatus: 201`.
- "A submitted review does not appear until approved" holds by design (the public list endpoint returns approved reviews only), but the end-to-end behaviour depends on T50 and T52 and the cache window, and was NOT VERIFIED here.

## Findings (none blocking)
1. **Alt text placeholder:** a new upload gets alt text from its file name, so the "EN alt required for publishing" check never fires for new uploads. A human should decide whether to allow an empty alt on create (a `packages/db` change).
2. **Discard race (minor):** `POST /api/admin/uploads/discard` deletes any unused `tours/` or `gear/` blob URL. A signed-in staff member could delete another staff member's file in the short window between its upload and its row insert. Only staff can call it, so low risk.
3. **No automated test for `PhotosSection` / `PhotoTile` behaviour** (drag, alt save, confirm), only render tests and the pure helpers. Interaction needs a browser check.
4. **Final encode can exceed 1 MB** for very detailed photos (the loop returns the last attempt); it stays far below the 8 MB limit.
5. **Gear photos:** the token route accepts `gear/<id>/`, but T43 has no gear photo UI.
6. T51: the rating span in `ReviewsSection` has `aria-label` without a role, and the empty stars render as "★" characters (CSS decides how they look); small accessibility polish only. The review dialog and sections have no component tests (outside the Codex allowlist).
7. H2 (original path survives the Vercel `/api` rewrite) is still unverified for `/api/admin/uploads`, `/api/admin/uploads/discard` and `/api/admin/photos/:id`.

## What remains (for a human)
1. Add `BLOB_READ_WRITE_TOKEN` to the **admin** Vercel project (gate H4) and to `apps/admin/.env.local`. Agents cannot write `.env*` files. Without it the upload routes answer 503 `UPLOADS_NOT_CONFIGURED`.
2. Real-upload checks after H4: a 4000 px JPEG ends up at most 2400 px wide and about 1 MB, is shown in the editor, appears on the web after publishing (allow the 5 minute cache); a photo under 1600 px shows the width message; reordering changes the cover on the web; removing a photo deletes the file from the store unless a duplicated tour still uses it; `POST /api/admin/uploads` without a session returns 401 on the deployment.
3. T51 in a browser: write a review, see the thank-you text, approve it in the admin (T52), see it on the tour page.

## Pending graph writes (memory graph unavailable this run)
- After an `open_nodes` check, add to `Decision: Cirrus API routes use @cirrus/server toolkit` (or create `Decision: Cirrus photo uploads` if none exists): "2026-12-02 T43 verify: routes in `apps/admin/server/routes/uploads.ts` (POST `/api/admin/uploads` token route, POST `/api/admin/uploads/discard`, DELETE `/api/admin/photos/:id`), helpers in `server/lib/upload-target.ts`, client in `src/lib/upload-photo.ts`, `@vercel/blob` ^2.9.0. Env `BLOB_READ_WRITE_TOKEN` (H4) on the admin project; without it 503 UPLOADS_NOT_CONFIGURED. Convention: delete the row first, then the blob, and only when no other row uses the URL and the URL is on `*.blob.vercel-storage.com`. `registerUploads` is registered before `registerTours` (first match wins). Placeholder alt text from the file name. Tests: uploads 39, upload-photo 25. Real upload unverified (H4); H2 unverified for the new paths."
- Add to the same entity or a T51 note: "T51 web reviews: `apps/web/src/components/reviews/` (ReviewsSection, ReviewDialog on native `<dialog>`), `api/reviews.ts` with response-shape validation; 10 tests in `api/reviews.test.ts`; end-to-end approval flow unverified."
- Update the matching `confidence.jsonl` rows in the same step (verified 2026-12-02, static review plus gates; real upload unverified).

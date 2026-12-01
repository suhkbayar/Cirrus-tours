---
id: T43
title: Photo uploads to Vercel Blob
phase: 4-tours-admin
depends_on: [T42]
gates: [D3, H4]
locks: []
executor: claude
size: M
---
# T43 — Photo uploads

## Goal
Staff can drag photos into the tour editor. The photos are resized in the browser, uploaded straight to Vercel
Blob, and can be reordered, with the first photo as the cover. The mock-up says "JPG or PNG, at least 1600 px wide.
We resize and compress automatically."

## Ownership
Claude track of session T43 (T51 is the Codex track).
- `apps/admin/server/routes/uploads.ts` and `uploads.test.ts` (new), `apps/admin/server/routes/index.ts`, and the
  photo-delete route next to them
- `apps/admin/src/lib/upload-photo.ts` and its tests (new), `apps/admin/src/components/tour-editor/**` (the photos
  section), `apps/admin/src/pages/TourEditor.tsx`
- `apps/admin/package.json` and `yarn.lock`: add `@vercel/blob` with `yarn workspace @cirrus/admin add`

API code goes under `server/`, never `api/` (context.md → API architecture). Tests mock `@vercel/blob`; never read or require a real `BLOB_READ_WRITE_TOKEN`. Without the token the
token route answers `503 UPLOADS_NOT_CONFIGURED` (log the variable name only), like the auth 503. List the new
env var in the handoff: agents cannot write `.env*` files. Nothing under `apps/web/**`.

## Scope
1. **Token route.** `POST /api/admin/uploads` (admin API, session required) implements `handleUpload` from
   `@vercel/blob/client`.
   - Allowed content type: `image/webp`, which is the output of the resize step.
   - Maximum size 8 MB.
   - Pathname prefix `tours/<tourId>/` or `gear/<gearId>/`. Validate that the id exists.
   - Add a random suffix to every file name.
2. **Client pipeline** in `apps/admin/src/lib/upload-photo.ts`.
   - Accept JPEG and PNG.
   - Read the dimensions with `createImageBitmap`. Reject images narrower than 1600 px with the mock-up's wording.
   - Resize so the long edge is at most 2400 px, then encode as WebP at about 0.82 quality with
     `OffscreenCanvas` (falling back to `canvas`).
   - Upload with `upload()` from `@vercel/blob/client`.
   - Then call `POST /api/admin/tours/:id/photos` with the URL and dimensions. Do **not** rely on
     `onUploadCompleted`: it does not fire on localhost.
3. **Editor UI**, replacing T42's read-only photos section:
   - A drop zone, plus a "browse" link.
   - Per-file progress.
   - A grid with the "Cover" badge on the first photo.
   - Drag to reorder with dnd-kit, saved with `PUT /photos/order`.
   - Alt text fields (EN required for publishing).
   - "✕" to remove, after confirmation. This deletes the DB row, then the blob with `del()`, through an admin route.
4. **Errors.** A failed upload leaves no DB row. A failed DB insert after a successful upload deletes the blob.
5. **Tests.** The token route's validation (type, size, prefix, auth) and the resize maths (a pure function for the
   target size).

## Acceptance criteria
- [ ] A 4000 px JPEG becomes an image of at most 2400 px and at most ~1 MB, stored in Blob and shown in the editor
      and, after publishing, on the web.
- [ ] Reordering changes the cover on the web.
- [ ] Without a session, the token route returns 401.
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

Real uploads need H4 (`BLOB_READ_WRITE_TOKEN`), checked by the human after the run.

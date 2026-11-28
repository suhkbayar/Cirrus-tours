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

## Verify
```
yarn build && yarn check-types && yarn lint && yarn test
```
Uploading needs `BLOB_READ_WRITE_TOKEN` in `apps/admin/.env.local` (H4).

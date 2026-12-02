import { del } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
import { deletePhoto } from '@cirrus/db';
import { HttpError, json, readJson, z, type Router } from '@cirrus/server';
import { blobPathnameOf, blobUrlInUse, parseUploadPathname, uploadTargetExists } from '../lib/upload-target.js';
import { toHttpError } from './tours.js';

const noStore = { 'cache-control': 'no-store' };

/** The resize step outputs WebP, and nothing else may be uploaded. */
export const UPLOAD_CONTENT_TYPES = ['image/webp'];
export const UPLOAD_MAX_BYTES = 8 * 1024 * 1024;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What `upload()` from @vercel/blob/client posts to the token route. Anything else (such as a completion callback) is refused. */
const tokenEventSchema = z.object({
  type: z.literal('blob.generate-client-token'),
  payload: z.object({
    pathname: z.string().min(1).max(300),
    multipart: z.boolean().default(false),
    clientPayload: z.string().max(2000).nullable().default(null),
  }),
});

const discardSchema = z.object({ url: z.url({ protocol: /^https$/ }).max(2000) });

/** The upload routes are useless without the Blob token, so say so with a 503 and name only the variable. */
function requireBlobToken(): void {
  if (process.env.BLOB_READ_WRITE_TOKEN) return;
  console.error('BLOB_READ_WRITE_TOKEN is not set: photo uploads are disabled.');
  throw new HttpError(503, 'UPLOADS_NOT_CONFIGURED', 'Photo uploads are not set up yet. Ask the site owner to connect Vercel Blob.');
}

/**
 * Deletes the blob behind `url` when it is one of ours and no row uses it any more. Never throws: the database row is
 * already gone (or was never created) by now, so a failed delete only leaves an orphan, and the log names no secret.
 */
async function deleteBlobIfUnused(url: string): Promise<boolean> {
  if (!blobPathnameOf(url)) return false;
  try {
    if (await blobUrlInUse(url)) return false;
  } catch (error) {
    console.error('Could not check the photo blob:', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
  return removeBlob(url);
}

async function removeBlob(url: string): Promise<boolean> {
  try {
    await del(url);
    return true;
  } catch (error) {
    console.error('Could not delete the photo blob:', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
}

/**
 * Photo upload routes (T43), all behind the /api/admin session guard. Registered before the tour routes so that
 * DELETE /api/admin/photos/:id here is the one that matches.
 */
export function registerUploads(router: Router): void {
  // Hands the browser a short-lived client token for one WebP file under tours/<id>/ or gear/<id>/.
  router.post('/api/admin/uploads', async (context) => {
    requireBlobToken();
    const body = await readJson(context.request, tokenEventSchema);

    const result = await handleUpload({
      body,
      request: context.request,
      onBeforeGenerateToken: async (pathname) => {
        const target = parseUploadPathname(pathname);
        if (!target) {
          throw new HttpError(422, 'INVALID_UPLOAD_PATH', 'Photos go under tours/<tour id>/ or gear/<item id>/ with a plain file name.');
        }
        if (!(await uploadTargetExists(target))) {
          throw target.kind === 'tours'
            ? new HttpError(404, 'TOUR_NOT_FOUND', 'Tour not found.')
            : new HttpError(404, 'GEAR_NOT_FOUND', 'Gear item not found.');
        }
        return {
          allowedContentTypes: UPLOAD_CONTENT_TYPES,
          maximumSizeInBytes: UPLOAD_MAX_BYTES,
          addRandomSuffix: true,
        };
      },
    });
    return json(result, { headers: noStore });
  });

  // The browser has no delete rights, so it asks here to remove a blob whose database insert failed.
  router.post('/api/admin/uploads/discard', async (context) => {
    requireBlobToken();
    const { url } = await readJson(context.request, discardSchema);
    if (!blobPathnameOf(url)) {
      throw new HttpError(422, 'INVALID_BLOB_URL', 'That is not an uploaded photo.');
    }
    let inUse: boolean;
    try {
      inUse = await blobUrlInUse(url);
    } catch (error) {
      throw toHttpError(error);
    }
    if (inUse) throw new HttpError(409, 'BLOB_IN_USE', 'That photo is still used on the site.');
    return json({ deleted: await removeBlob(url) }, { headers: noStore });
  });

  // Row first, blob second: a failed blob delete leaves an unused file, never a photo row that points nowhere.
  router.delete('/api/admin/photos/:id', async (context) => {
    const id = context.params.id;
    if (!UUID_PATTERN.test(id)) throw new HttpError(404, 'PHOTO_NOT_FOUND', 'Photo not found.');
    let removed: { url: string };
    try {
      removed = await deletePhoto(id);
    } catch (error) {
      throw toHttpError(error);
    }
    const blobDeleted = await deleteBlobIfUnused(removed.url);
    return json({ url: removed.url, blobDeleted }, { headers: noStore });
  });
}

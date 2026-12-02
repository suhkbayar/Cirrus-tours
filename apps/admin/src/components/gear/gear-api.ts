import { api, ApiError } from '@/lib/api';
import { UploadError, checkFile, defaultDeps, discardBlob, safeFileName, type PreparedImage } from '@/lib/upload-photo';
import {
  itemToUpdate,
  type AdminGearItem,
  type GearCreateBody,
  type GearUpdateBody,
} from './gear-model';

export function listGear(): Promise<AdminGearItem[]> {
  return api('/api/admin/gear');
}

export function createGear(body: GearCreateBody): Promise<AdminGearItem> {
  return api('/api/admin/gear', { method: 'POST', body });
}

export function updateGear(id: string, body: GearUpdateBody): Promise<AdminGearItem> {
  return api(`/api/admin/gear/${encodeURIComponent(id)}`, { method: 'PUT', body });
}

export function setGearActive(id: string, active: boolean): Promise<AdminGearItem> {
  return api(`/api/admin/gear/${encodeURIComponent(id)}`, { method: 'PATCH', body: { active } });
}

/** Saves the display order; `ids` must be every item once. Returns the items as stored. */
export function reorderGear(ids: string[]): Promise<AdminGearItem[]> {
  return api('/api/admin/gear/order', { method: 'PUT', body: { ids } });
}

/** A message for staff for any failure from the calls above or from a photo upload. */
export function gearErrorMessage(error: unknown): string {
  if (error instanceof UploadError) return error.message;
  if (error instanceof ApiError) {
    if (error.code === 'GEAR_NOT_FOUND') return 'That item no longer exists. Reload the page.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

export const isStale = (error: unknown): boolean => error instanceof ApiError && error.code === 'STALE_GEAR';

// ---------------------------------------------------------------------------------------------------
// Photo
// ---------------------------------------------------------------------------------------------------

export type GearUploadStage = 'preparing' | 'uploading' | 'saving';

/** Everything replaceGearPhoto touches outside the file itself, injectable so the order of calls can be tested. */
export type GearUploadDeps = {
  prepare: (file: File) => Promise<PreparedImage>;
  putBlob: (pathname: string, body: Blob, onPercent: (percent: number) => void) => Promise<{ url: string }>;
  save: (id: string, body: GearUpdateBody) => Promise<AdminGearItem>;
  discard: (url: string) => Promise<unknown>;
};

export const defaultGearUploadDeps: GearUploadDeps = {
  prepare: defaultDeps.prepare,
  putBlob: defaultDeps.putBlob,
  save: updateGear,
  discard: discardBlob,
};

/**
 * Resizes and uploads the file to gear/<id>/, then saves the new URL on the item with a PUT of the *saved* values
 * (unsaved edits in the form are not sent). A failed upload changes nothing. A failed save deletes the new blob again
 * (best effort) and rethrows. After a successful save the old blob is deleted, also best effort: the server only
 * deletes files on Vercel Blob that no row uses any more, so the seeded photos are never touched.
 */
export async function replaceGearPhoto(
  file: File,
  item: AdminGearItem,
  options: { onProgress?: (stage: GearUploadStage, percent: number) => void; deps?: GearUploadDeps } = {},
): Promise<AdminGearItem> {
  const { onProgress = () => {}, deps = defaultGearUploadDeps } = options;

  const fileProblem = checkFile(file);
  if (fileProblem) throw new UploadError(fileProblem);

  onProgress('preparing', 0);
  const prepared = await deps.prepare(file);

  onProgress('uploading', 0);
  let blob: { url: string };
  try {
    blob = await deps.putBlob(`gear/${item.id}/${safeFileName(file.name)}`, prepared.blob, (percent) =>
      onProgress('uploading', Math.round(percent)),
    );
  } catch {
    throw new UploadError('The upload failed. Check your connection and try again. If it keeps failing, photo uploads may not be set up yet.');
  }

  onProgress('saving', 100);
  let saved: AdminGearItem;
  try {
    saved = await deps.save(item.id, itemToUpdate(item, { photoUrl: blob.url }));
  } catch (error) {
    await deps.discard(blob.url).catch(() => {
      // The file stays as an unused orphan; the save error is the one staff need to see.
    });
    throw error;
  }

  if (item.photoUrl && item.photoUrl !== blob.url) {
    await deps.discard(item.photoUrl).catch(() => {
      // Same: an orphaned old file costs storage, nothing else.
    });
  }
  return saved;
}

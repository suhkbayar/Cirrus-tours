import { upload } from '@vercel/blob/client';
import { api } from './api';
import type { AdminTourPhoto } from './tour-editor';

/** A photo the browser refuses before anything is sent: wrong type, too narrow, unreadable. The message is for staff. */
export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UploadError';
  }
}

export const MIN_WIDTH = 1600;
export const MAX_EDGE = 2400;
/** About 1 MB: the encoder steps down in quality until the file fits. */
export const TARGET_BYTES = 1_000_000;
export const QUALITY_STEPS = [0.82, 0.72, 0.62] as const;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png'] as const;

export const UPLOAD_HELP = 'Use a JPG or PNG at least 1600 px wide.';

// ---------------------------------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------------------------------

/** The size to draw at: the long edge at most 2400 px, never enlarged, both sides whole pixels. */
export function targetSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The mock-up's wording for a photo that is too narrow, or null when it is wide enough. */
export function widthError(width: number): string | null {
  return width >= MIN_WIDTH ? null : `This photo is ${width} px wide. ${UPLOAD_HELP}`;
}

/** Only JPEG and PNG files go through the resize step. */
export function checkFile(file: { name: string; type: string }): string | null {
  return (ACCEPTED_TYPES as readonly string[]).includes(file.type)
    ? null
    : `${file.name || 'This file'} is not a JPG or PNG. ${UPLOAD_HELP}`;
}

function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]*$/, '');
}

/** `Gobi Dunes (1).JPG` -> `gobi-dunes-1.webp`: lower case, `a-z0-9-` only, short enough for the server's pattern. */
export function safeFileName(fileName: string): string {
  const slug = baseName(fileName)
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return `${slug || 'photo'}.webp`;
}

/** The placeholder alt text for a new photo (alt text is required by the API); staff edit it right after the upload. */
export function defaultAlt(fileName: string): string {
  const words = baseName(fileName).replace(/[-_.\s]+/g, ' ').trim().slice(0, 300);
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Tour photo';
}

/**
 * Encodes at the first quality, and again at each lower one while the result is over the budget. The last attempt is
 * returned even when it is still over: the server limit (8 MB) is far above it.
 */
export async function encodeWithinBudget(
  encode: (quality: number) => Promise<Blob>,
  budget = TARGET_BYTES,
  qualities: readonly number[] = QUALITY_STEPS,
): Promise<Blob> {
  let blob: Blob | null = null;
  for (const quality of qualities) {
    blob = await encode(quality);
    if (blob.size <= budget) return blob;
  }
  if (!blob) throw new UploadError('This photo could not be compressed.');
  return blob;
}

// ---------------------------------------------------------------------------------------------------
// Browser steps (no DOM is touched at import time)
// ---------------------------------------------------------------------------------------------------

export type PreparedImage = { blob: Blob; width: number; height: number };

export async function canvasToBlob(canvas: OffscreenCanvas | HTMLCanvasElement, quality: number): Promise<Blob> {
  const options = { type: 'image/webp', quality };
  if ('convertToBlob' in canvas) return canvas.convertToBlob(options);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), options.type, options.quality);
  });
}

export function makeCanvas(width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Decodes (honouring the EXIF rotation), rejects narrow photos, resizes and encodes as WebP of about 1 MB. */
export async function prepareImage(file: File): Promise<PreparedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new UploadError(`${file.name || 'This file'} could not be read as a picture. ${UPLOAD_HELP}`);
  }

  try {
    const tooNarrow = widthError(bitmap.width);
    if (tooNarrow) throw new UploadError(tooNarrow);

    const size = targetSize(bitmap.width, bitmap.height);
    const canvas = makeCanvas(size.width, size.height);
    const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
    if (!context) throw new UploadError('This browser cannot resize pictures. Try a recent Chrome, Edge, Firefox or Safari.');
    // A PNG with transparency would otherwise show the page behind it.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size.width, size.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, size.width, size.height);

    const blob = await encodeWithinBudget(async (quality) => {
      const encoded = await canvasToBlob(canvas, quality);
      // Browsers that cannot encode WebP quietly return a PNG instead.
      if (encoded.type !== 'image/webp') {
        throw new UploadError('This browser cannot save WebP pictures. Try a recent Chrome, Edge, Firefox or Safari.');
      }
      return encoded;
    });
    return { blob, ...size };
  } finally {
    bitmap.close();
  }
}

// ---------------------------------------------------------------------------------------------------
// API calls
// ---------------------------------------------------------------------------------------------------

export type PhotoInput = { url: string; width: number; height: number; altEn: string };

export function createPhoto(tourId: string, input: PhotoInput): Promise<AdminTourPhoto> {
  return api(`/api/admin/tours/${tourId}/photos`, { method: 'POST', body: input });
}

/** Saves the new order; the first id becomes the cover. Returns the photos as stored. */
export function reorderPhotos(tourId: string, ids: string[]): Promise<AdminTourPhoto[]> {
  return api(`/api/admin/tours/${tourId}/photos/order`, { method: 'PUT', body: { ids } });
}

export function updatePhoto(id: string, patch: { altEn?: string; altMn?: string | null }): Promise<AdminTourPhoto> {
  return api(`/api/admin/photos/${id}`, { method: 'PATCH', body: patch });
}

/** Deletes the row, then the blob (unless another row still uses it). `blobDeleted` is false when the file is kept. */
export function deletePhoto(id: string): Promise<{ url: string; blobDeleted: boolean }> {
  return api(`/api/admin/photos/${id}`, { method: 'DELETE' });
}

/** Asks the server to delete a blob that no photo row points at (the browser has no delete rights). */
export function discardBlob(url: string): Promise<{ deleted: boolean }> {
  return api('/api/admin/uploads/discard', { method: 'POST', body: { url } });
}

// ---------------------------------------------------------------------------------------------------
// The whole sequence
// ---------------------------------------------------------------------------------------------------

export type UploadStage = 'preparing' | 'uploading' | 'saving';
export type UploadProgress = { stage: UploadStage; percent: number };

/** Everything uploadPhoto touches outside the file itself, injectable so the order of calls can be tested. */
export type UploadDeps = {
  prepare: (file: File) => Promise<PreparedImage>;
  putBlob: (pathname: string, body: Blob, onPercent: (percent: number) => void) => Promise<{ url: string }>;
  createPhoto: (tourId: string, input: PhotoInput) => Promise<AdminTourPhoto>;
  discard: (url: string) => Promise<unknown>;
};

export const defaultDeps: UploadDeps = {
  prepare: prepareImage,
  putBlob: (pathname, body, onPercent) =>
    upload(pathname, body, {
      access: 'public',
      handleUploadUrl: '/api/admin/uploads',
      contentType: 'image/webp',
      onUploadProgress: ({ percentage }) => onPercent(percentage),
    }),
  createPhoto,
  discard: discardBlob,
};

/**
 * Resizes, uploads to Vercel Blob and then creates the photo row. A failed upload leaves no row. A failed insert
 * deletes the blob again (best effort) and rethrows the insert's error. Does not use `onUploadCompleted`, which never
 * fires on localhost.
 */
export async function uploadPhoto(
  file: File,
  tourId: string,
  options: { onProgress?: (progress: UploadProgress) => void; deps?: UploadDeps } = {},
): Promise<AdminTourPhoto> {
  const { onProgress = () => {}, deps = defaultDeps } = options;

  const fileProblem = checkFile(file);
  if (fileProblem) throw new UploadError(fileProblem);

  onProgress({ stage: 'preparing', percent: 0 });
  const prepared = await deps.prepare(file);

  onProgress({ stage: 'uploading', percent: 0 });
  let blob: { url: string };
  try {
    blob = await deps.putBlob(`tours/${tourId}/${safeFileName(file.name)}`, prepared.blob, (percent) =>
      onProgress({ stage: 'uploading', percent: Math.round(percent) }),
    );
  } catch {
    throw new UploadError('The upload failed. Check your connection and try again. If it keeps failing, photo uploads may not be set up yet.');
  }

  onProgress({ stage: 'saving', percent: 100 });
  try {
    return await deps.createPhoto(tourId, {
      url: blob.url,
      width: prepared.width,
      height: prepared.height,
      altEn: defaultAlt(file.name),
    });
  } catch (error) {
    try {
      await deps.discard(blob.url);
    } catch {
      // The file stays as an unused orphan in the store; the original error is the one staff need to see.
    }
    throw error;
  }
}

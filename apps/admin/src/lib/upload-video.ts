import { upload } from '@vercel/blob/client';
import type { TourVideoDTO } from '@cirrus/db/types';
import { api } from './api';
import { UploadError, canvasToBlob, discardBlob, makeCanvas } from './upload-photo';

/*
 * A tour's card clip (the looping video on the home page carousel). The file goes to Vercel Blob as it is: browsers
 * cannot re-encode video, so staff are asked for a short, compressed MP4. The poster (the still shown before the clip
 * plays) is cut from the clip here and uploaded as WebP next to it.
 */

/** The server refuses anything larger (VIDEO_MAX_BYTES in server/routes/uploads.ts). */
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
/** Above this the site gets slow on phones; staff see a warning but may go ahead. */
export const VIDEO_WARN_BYTES = 15 * 1024 * 1024;
export const POSTER_MAX_EDGE = 1600;
export const POSTER_QUALITY = 0.8;

export const VIDEO_HELP = 'Use an MP4 (H.264), 10 to 20 seconds, no sound needed, under 15 MB. Portrait (4:5) fits the card best.';

// ---------------------------------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------------------------------

/** MP4 only (some systems report an empty type, so the extension counts too), and not over the server limit. */
export function checkVideoFile(file: { name: string; type: string; size: number }): string | null {
  const isMp4 = file.type === 'video/mp4' || (file.type === '' && /\.mp4$/i.test(file.name));
  if (!isMp4) return `${file.name || 'This file'} is not an MP4. ${VIDEO_HELP}`;
  if (file.size > VIDEO_MAX_BYTES) {
    return `${file.name || 'This file'} is ${formatMegabytes(file.size)}; the limit is ${formatMegabytes(VIDEO_MAX_BYTES)}. ${VIDEO_HELP}`;
  }
  return null;
}

export function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** `Gobi Dunes (1).MP4` -> `gobi-dunes-1`: lower case, `a-z0-9-` only, short enough for the server's file pattern. */
export function safeBaseName(fileName: string): string {
  const slug = fileName
    .replace(/\.[^.]*$/, '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
  return slug || 'clip';
}

/** The poster frame: a second in, or a tenth of the way for very short clips, so it is not a black first frame. */
export function posterTime(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(1, duration / 10);
}

/** The long edge at most POSTER_MAX_EDGE, never enlarged. */
export function posterSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, POSTER_MAX_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// ---------------------------------------------------------------------------------------------------
// Browser step: cut the poster from the clip
// ---------------------------------------------------------------------------------------------------

const unreadable = (name: string) =>
  new UploadError(`${name || 'This video'} could not be played in this browser, so visitors could not play it either. ${VIDEO_HELP}`);

function once(target: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      target.removeEventListener(event, done);
      target.removeEventListener('error', failed);
      resolve();
    };
    const failed = () => {
      target.removeEventListener(event, done);
      target.removeEventListener('error', failed);
      reject(new Error('video error'));
    };
    target.addEventListener(event, done);
    target.addEventListener('error', failed);
  });
}

/**
 * Plays the file in a hidden video element, seeks to `posterTime` and saves that frame as WebP. Failing to decode means
 * the codec is one browsers cannot play (such as HEVC from a phone), which is worth stopping for.
 */
export async function capturePoster(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    const loaded = once(video, 'loadeddata');
    video.src = url;
    await loaded.catch(() => {
      throw unreadable(file.name);
    });
    if (!video.videoWidth || !video.videoHeight) throw unreadable(file.name);

    const seeked = once(video, 'seeked');
    video.currentTime = posterTime(video.duration);
    await seeked.catch(() => {
      throw unreadable(file.name);
    });

    const size = posterSize(video.videoWidth, video.videoHeight);
    const canvas = makeCanvas(size.width, size.height);
    const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
    if (!context) throw new UploadError('This browser cannot draw video frames. Try a recent Chrome, Edge, Firefox or Safari.');
    context.drawImage(video, 0, 0, size.width, size.height);
    const blob = await canvasToBlob(canvas, POSTER_QUALITY);
    if (blob.type !== 'image/webp') {
      throw new UploadError('This browser cannot save WebP pictures. Try a recent Chrome, Edge, Firefox or Safari.');
    }
    return blob;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

// ---------------------------------------------------------------------------------------------------
// API calls
// ---------------------------------------------------------------------------------------------------

const videoPath = (tourId: string) => `/api/admin/tours/${encodeURIComponent(tourId)}/video`;

export function saveVideo(tourId: string, input: { url: string; posterUrl: string }): Promise<{ video: TourVideoDTO }> {
  return api(videoPath(tourId), { method: 'PUT', body: input });
}

/** Clears the clip, then the server deletes its files unless another tour still uses them. */
export function deleteVideo(tourId: string): Promise<{ video: null }> {
  return api(videoPath(tourId), { method: 'DELETE' });
}

// ---------------------------------------------------------------------------------------------------
// The whole sequence
// ---------------------------------------------------------------------------------------------------

export type VideoUploadStage = 'preparing' | 'uploading' | 'saving';
export type VideoUploadProgress = { stage: VideoUploadStage; percent: number };

/** Everything uploadVideo touches outside the file itself, injectable so the order of calls can be tested. */
export type VideoUploadDeps = {
  capture: (file: File) => Promise<Blob>;
  putBlob: (
    pathname: string,
    body: Blob,
    options: { contentType: string; multipart: boolean; onPercent: (percent: number) => void },
  ) => Promise<{ url: string }>;
  save: (tourId: string, input: { url: string; posterUrl: string }) => Promise<{ video: TourVideoDTO }>;
  discard: (url: string) => Promise<unknown>;
};

/** Files over this go up in parts, which survives a flaky connection better. */
const MULTIPART_FROM_BYTES = 8 * 1024 * 1024;

export const defaultVideoDeps: VideoUploadDeps = {
  capture: capturePoster,
  putBlob: (pathname, body, { contentType, multipart, onPercent }) =>
    upload(pathname, body, {
      access: 'public',
      handleUploadUrl: '/api/admin/uploads',
      contentType,
      multipart,
      onUploadProgress: ({ percentage }) => onPercent(percentage),
    }),
  save: saveVideo,
  discard: discardBlob,
};

/**
 * Cuts the poster, uploads the clip and the poster to Vercel Blob, then saves both on the tour (replacing any clip it
 * had). A failure after an upload discards what was uploaded (best effort) and rethrows.
 */
export async function uploadVideo(
  file: File,
  tourId: string,
  options: { onProgress?: (progress: VideoUploadProgress) => void; deps?: VideoUploadDeps } = {},
): Promise<TourVideoDTO> {
  const { onProgress = () => {}, deps = defaultVideoDeps } = options;

  const fileProblem = checkVideoFile(file);
  if (fileProblem) throw new UploadError(fileProblem);

  onProgress({ stage: 'preparing', percent: 0 });
  const poster = await deps.capture(file);

  const base = `tours/${tourId}/${safeBaseName(file.name)}`;
  const uploaded: string[] = [];
  const discardAll = async () => {
    for (const url of uploaded) {
      try {
        await deps.discard(url);
      } catch {
        // The file stays as an unused orphan in the store; the original error is the one staff need to see.
      }
    }
  };

  onProgress({ stage: 'uploading', percent: 0 });
  let videoUrl: string;
  let posterUrl: string;
  try {
    // The clip is nearly all of the bytes, so its progress stands for the whole upload.
    ({ url: videoUrl } = await deps.putBlob(`${base}.mp4`, file, {
      contentType: 'video/mp4',
      multipart: file.size > MULTIPART_FROM_BYTES,
      onPercent: (percent) => onProgress({ stage: 'uploading', percent: Math.round(percent) }),
    }));
    uploaded.push(videoUrl);
    ({ url: posterUrl } = await deps.putBlob(`${base}-poster.webp`, poster, {
      contentType: 'image/webp',
      multipart: false,
      onPercent: () => {},
    }));
    uploaded.push(posterUrl);
  } catch {
    await discardAll();
    throw new UploadError('The upload failed. Check your connection and try again. If it keeps failing, uploads may not be set up yet.');
  }

  onProgress({ stage: 'saving', percent: 100 });
  try {
    const { video } = await deps.save(tourId, { url: videoUrl, posterUrl });
    return video;
  } catch (error) {
    await discardAll();
    throw error;
  }
}

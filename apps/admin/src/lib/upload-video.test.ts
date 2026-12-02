import { describe, expect, it, vi } from 'vitest';
import { UploadError } from './upload-photo';
import {
  VIDEO_MAX_BYTES,
  checkVideoFile,
  posterSize,
  posterTime,
  safeBaseName,
  uploadVideo,
  type VideoUploadDeps,
} from './upload-video';

const tourId = '3f1c2b9e-8a4d-4c1e-9b7a-2d5e6f708192';
const blobBase = `https://abc.public.blob.vercel-storage.com/tours/${tourId}`;

describe('checkVideoFile', () => {
  it('accepts an MP4', () => {
    expect(checkVideoFile({ name: 'gobi.mp4', type: 'video/mp4', size: 5_000_000 })).toBeNull();
  });

  it('accepts an .mp4 whose type the system left empty', () => {
    expect(checkVideoFile({ name: 'gobi.MP4', type: '', size: 5_000_000 })).toBeNull();
  });

  it.each([
    ['a QuickTime movie', { name: 'gobi.mov', type: 'video/quicktime', size: 1 }],
    ['a WebM', { name: 'gobi.webm', type: 'video/webm', size: 1 }],
    ['a photo', { name: 'gobi.jpg', type: 'image/jpeg', size: 1 }],
  ])('refuses %s', (_name, file) => {
    expect(checkVideoFile(file)).toMatch(/is not an MP4/);
  });

  it('refuses a file over the server limit and names both sizes', () => {
    expect(checkVideoFile({ name: 'big.mp4', type: 'video/mp4', size: VIDEO_MAX_BYTES + 1 })).toMatch(
      /big\.mp4 is 50\.0 MB; the limit is 50\.0 MB/,
    );
  });
});

describe('safeBaseName', () => {
  it('makes a lower-case slug the server pattern accepts', () => {
    expect(safeBaseName('Gobi Dunes (1).MP4')).toBe('gobi-dunes-1');
    expect(safeBaseName('Хөвсгөл.mp4')).toBe('clip');
    expect(safeBaseName(`${'a'.repeat(80)}.mp4`)).toHaveLength(50);
  });
});

describe('poster frame', () => {
  it('takes the frame a second in, or a tenth of a short clip', () => {
    expect(posterTime(12)).toBe(1);
    expect(posterTime(5)).toBe(0.5);
    expect(posterTime(Number.NaN)).toBe(0);
  });

  it('keeps the long edge at 1600 or less and never enlarges', () => {
    expect(posterSize(2160, 2700)).toEqual({ width: 1280, height: 1600 });
    expect(posterSize(720, 900)).toEqual({ width: 720, height: 900 });
  });
});

describe('uploadVideo call order', () => {
  const file = new File([new Uint8Array(10)], 'Gobi Dunes.mp4', { type: 'video/mp4' });
  const poster = new Blob(['p'], { type: 'image/webp' });

  function makeDeps(overrides: Partial<VideoUploadDeps> = {}) {
    const calls: string[] = [];
    const deps: VideoUploadDeps = {
      capture: vi.fn(async () => {
        calls.push('capture');
        return poster;
      }),
      putBlob: vi.fn(async (pathname: string) => {
        calls.push(`put ${pathname}`);
        return { url: `${blobBase}/${pathname.split('/').pop()}` };
      }),
      save: vi.fn(async (_tourId: string, input: { url: string; posterUrl: string }) => {
        calls.push('save');
        return { video: input };
      }),
      discard: vi.fn(async (url: string) => {
        calls.push(`discard ${url}`);
      }),
      ...overrides,
    };
    return { deps, calls };
  }

  it('cuts the poster, uploads the clip then the poster, then saves both on the tour', async () => {
    const { deps, calls } = makeDeps();
    const stages: string[] = [];
    const video = await uploadVideo(file, tourId, { deps, onProgress: ({ stage }) => stages.push(stage) });

    expect(calls).toEqual([
      'capture',
      `put tours/${tourId}/gobi-dunes.mp4`,
      `put tours/${tourId}/gobi-dunes-poster.webp`,
      'save',
    ]);
    expect(video).toEqual({ url: `${blobBase}/gobi-dunes.mp4`, posterUrl: `${blobBase}/gobi-dunes-poster.webp` });
    expect(vi.mocked(deps.putBlob).mock.calls[0][2]).toMatchObject({ contentType: 'video/mp4', multipart: false });
    expect(vi.mocked(deps.putBlob).mock.calls[1][2]).toMatchObject({ contentType: 'image/webp' });
    expect(stages).toEqual(['preparing', 'uploading', 'saving']);
  });

  it('refuses a file that is not an MP4 before doing anything', async () => {
    const { deps, calls } = makeDeps();
    const mov = new File(['x'], 'clip.mov', { type: 'video/quicktime' });
    await expect(uploadVideo(mov, tourId, { deps })).rejects.toBeInstanceOf(UploadError);
    expect(calls).toEqual([]);
  });

  it('uploads nothing when the browser cannot play the clip', async () => {
    const { deps, calls } = makeDeps({
      capture: vi.fn(async () => {
        throw new UploadError('could not be played');
      }),
    });
    await expect(uploadVideo(file, tourId, { deps })).rejects.toThrow('could not be played');
    expect(calls).toEqual([]);
  });

  it('discards the clip when the poster upload fails, and saves nothing', async () => {
    const { deps, calls } = makeDeps();
    vi.mocked(deps.putBlob)
      .mockImplementationOnce(async (pathname) => {
        calls.push(`put ${pathname}`);
        return { url: `${blobBase}/gobi-dunes.mp4` };
      })
      .mockImplementationOnce(async () => {
        throw new Error('network');
      });
    await expect(uploadVideo(file, tourId, { deps })).rejects.toThrow(/upload failed/);
    expect(calls).toEqual(['capture', `put tours/${tourId}/gobi-dunes.mp4`, `discard ${blobBase}/gobi-dunes.mp4`]);
  });

  it('discards both files and rethrows the save error when saving fails', async () => {
    const failure = new Error('save failed');
    const { deps, calls } = makeDeps({
      save: vi.fn(async () => {
        throw failure;
      }),
    });
    await expect(uploadVideo(file, tourId, { deps })).rejects.toBe(failure);
    expect(calls.slice(-2)).toEqual([
      `discard ${blobBase}/gobi-dunes.mp4`,
      `discard ${blobBase}/gobi-dunes-poster.webp`,
    ]);
  });

  it('still rethrows the save error when a discard also fails', async () => {
    const failure = new Error('save failed');
    const { deps } = makeDeps({
      save: vi.fn(async () => {
        throw failure;
      }),
      discard: vi.fn(async () => {
        throw new Error('discard failed');
      }),
    });
    await expect(uploadVideo(file, tourId, { deps })).rejects.toBe(failure);
  });
});

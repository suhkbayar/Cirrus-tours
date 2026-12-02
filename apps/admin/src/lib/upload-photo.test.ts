import { describe, expect, it, vi } from 'vitest';
import {
  QUALITY_STEPS,
  TARGET_BYTES,
  UploadError,
  checkFile,
  defaultAlt,
  encodeWithinBudget,
  safeFileName,
  targetSize,
  uploadPhoto,
  widthError,
  type UploadDeps,
} from './upload-photo';
import type { AdminTourPhoto } from './tour-editor';

const tourId = '3f1c2b9e-8a4d-4c1e-9b7a-2d5e6f708192';

describe('targetSize', () => {
  it('scales a 4000x3000 landscape to 2400x1800', () => {
    expect(targetSize(4000, 3000)).toEqual({ width: 2400, height: 1800 });
  });

  it('scales a portrait by its long (vertical) edge', () => {
    expect(targetSize(3000, 4000)).toEqual({ width: 1800, height: 2400 });
  });

  it('keeps exactly 1600 wide as it is', () => {
    expect(targetSize(1600, 1200)).toEqual({ width: 1600, height: 1200 });
  });

  it('never enlarges a photo that is already within 2400', () => {
    expect(targetSize(2400, 1600)).toEqual({ width: 2400, height: 1600 });
    expect(targetSize(1800, 1800)).toEqual({ width: 1800, height: 1800 });
  });

  it('rounds to whole pixels and keeps the long edge at 2400 or less', () => {
    const size = targetSize(5001, 3333);
    expect(Number.isInteger(size.width) && Number.isInteger(size.height)).toBe(true);
    expect(Math.max(size.width, size.height)).toBe(2400);
  });
});

describe('widthError', () => {
  it('rejects 1599 px with the mock-up wording', () => {
    expect(widthError(1599)).toBe('This photo is 1599 px wide. Use a JPG or PNG at least 1600 px wide.');
  });

  it('accepts exactly 1600 px', () => {
    expect(widthError(1600)).toBeNull();
    expect(widthError(4000)).toBeNull();
  });
});

describe('checkFile', () => {
  it.each(['image/jpeg', 'image/png'])('accepts %s', (type) => {
    expect(checkFile({ name: 'a', type })).toBeNull();
  });

  it.each(['image/webp', 'image/gif', 'image/heic', 'application/pdf', ''])('rejects "%s" with a clear message', (type) => {
    expect(checkFile({ name: 'trip.file', type })).toBe('trip.file is not a JPG or PNG. Use a JPG or PNG at least 1600 px wide.');
  });
});

describe('file names', () => {
  it('makes a lower-case slug ending in .webp, safe for the server pattern', () => {
    expect(safeFileName('Gobi Dunes (1).JPG')).toBe('gobi-dunes-1.webp');
    expect(safeFileName('../../etc/passwd.png')).toBe('etc-passwd.webp');
    expect(safeFileName('Монгол.jpg')).toBe('photo.webp');
    expect(safeFileName('.jpg')).toBe('photo.webp');
    expect(safeFileName(`${'a'.repeat(200)}.jpg`)).toMatch(/^[a-z0-9-]{1,60}\.webp$/);
  });

  it('derives a readable placeholder alt text', () => {
    expect(defaultAlt('gobi_dunes-at-dawn.JPG')).toBe('Gobi dunes at dawn');
    expect(defaultAlt('.png')).toBe('Tour photo');
    expect(defaultAlt(`${'word '.repeat(100)}.jpg`).length).toBeLessThanOrEqual(300);
  });
});

describe('encodeWithinBudget', () => {
  const blobOf = (size: number) => ({ size }) as Blob;

  it('stops at the first quality when the file already fits', async () => {
    const encode = vi.fn().mockResolvedValue(blobOf(TARGET_BYTES));
    const result = await encodeWithinBudget(encode);
    expect(result.size).toBe(TARGET_BYTES);
    expect(encode.mock.calls.map(([quality]) => quality)).toEqual([0.82]);
  });

  it('steps down 0.82, 0.72, 0.62 until the file fits', async () => {
    const sizes = [2_000_000, 1_400_000, 900_000];
    const encode = vi.fn(async (quality: number) => blobOf(sizes[QUALITY_STEPS.indexOf(quality as 0.82)]));
    const result = await encodeWithinBudget(encode);
    expect(result.size).toBe(900_000);
    expect(encode.mock.calls.map(([quality]) => quality)).toEqual([0.82, 0.72, 0.62]);
  });

  it('returns the smallest attempt when nothing fits', async () => {
    const encode = vi.fn().mockResolvedValue(blobOf(3_000_000));
    const result = await encodeWithinBudget(encode);
    expect(result.size).toBe(3_000_000);
    expect(encode).toHaveBeenCalledTimes(3);
  });
});

describe('uploadPhoto call order', () => {
  const stored: AdminTourPhoto = { id: 'p1', url: 'https://x.public.blob.vercel-storage.com/tours/a.webp', width: 2400, height: 1800, altEn: 'Gobi', altMn: null, position: 0 };
  const jpeg = new File(['x'], 'Gobi Dunes.jpg', { type: 'image/jpeg' });

  function makeDeps(overrides: Partial<UploadDeps> = {}, calls: string[] = []) {
    const deps: UploadDeps = {
      prepare: vi.fn(async () => {
        calls.push('prepare');
        return { blob: new Blob(['webp'], { type: 'image/webp' }), width: 2400, height: 1800 };
      }),
      putBlob: vi.fn(async (_pathname, _body, onPercent) => {
        calls.push('upload');
        onPercent(50);
        return { url: stored.url };
      }),
      createPhoto: vi.fn(async () => {
        calls.push('insert');
        return stored;
      }),
      discard: vi.fn(async () => {
        calls.push('discard');
        return { deleted: true };
      }),
      ...overrides,
    };
    return { deps, calls };
  }

  it('prepares, uploads, then inserts the row with the URL and the resized dimensions', async () => {
    const { deps, calls } = makeDeps();
    const progress = vi.fn();
    const photo = await uploadPhoto(jpeg, tourId, { deps, onProgress: progress });

    expect(photo).toBe(stored);
    expect(calls).toEqual(['prepare', 'upload', 'insert']);
    expect(deps.putBlob).toHaveBeenCalledWith(`tours/${tourId}/gobi-dunes.webp`, expect.any(Blob), expect.any(Function));
    expect(deps.createPhoto).toHaveBeenCalledWith(tourId, { url: stored.url, width: 2400, height: 1800, altEn: 'Gobi Dunes' });
    expect(progress).toHaveBeenCalledWith({ stage: 'uploading', percent: 50 });
    expect(progress).toHaveBeenLastCalledWith({ stage: 'saving', percent: 100 });
  });

  it('refuses a wrong file type before doing anything', async () => {
    const { deps, calls } = makeDeps();
    await expect(uploadPhoto(new File(['x'], 'a.gif', { type: 'image/gif' }), tourId, { deps })).rejects.toThrow(UploadError);
    expect(calls).toEqual([]);
  });

  it('passes a prepare error (such as a narrow photo) through and uploads nothing', async () => {
    const { deps, calls } = makeDeps({
      prepare: vi.fn(async () => {
        throw new UploadError(widthError(1200) as string);
      }),
    });
    await expect(uploadPhoto(jpeg, tourId, { deps })).rejects.toThrow('This photo is 1200 px wide.');
    expect(calls).toEqual([]);
  });

  it('creates no database row when the upload fails', async () => {
    const { deps } = makeDeps({
      putBlob: vi.fn(async () => {
        throw new Error('Failed to retrieve the client token');
      }),
    });
    await expect(uploadPhoto(jpeg, tourId, { deps })).rejects.toThrow('The upload failed');
    expect(deps.createPhoto).not.toHaveBeenCalled();
    expect(deps.discard).not.toHaveBeenCalled();
  });

  it('discards the blob and rethrows the insert error when the insert fails', async () => {
    const failure = new Error('insert failed');
    const calls: string[] = [];
    const { deps } = makeDeps(
      {
        createPhoto: vi.fn(async () => {
          calls.push('insert');
          throw failure;
        }),
      },
      calls,
    );
    await expect(uploadPhoto(jpeg, tourId, { deps })).rejects.toBe(failure);
    expect(calls).toEqual(['prepare', 'upload', 'insert', 'discard']);
    expect(deps.discard).toHaveBeenCalledWith(stored.url);
  });

  it('still rethrows the insert error when the discard also fails', async () => {
    const failure = new Error('insert failed');
    const { deps } = makeDeps({
      createPhoto: vi.fn(async () => {
        throw failure;
      }),
      discard: vi.fn(async () => {
        throw new Error('discard failed');
      }),
    });
    await expect(uploadPhoto(jpeg, tourId, { deps })).rejects.toBe(failure);
  });
});

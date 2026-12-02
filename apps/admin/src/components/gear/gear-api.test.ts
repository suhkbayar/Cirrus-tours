import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { UploadError } from '@/lib/upload-photo';
import { gearErrorMessage, isStale, replaceGearPhoto, type GearUploadDeps } from './gear-api';
import type { AdminGearItem } from './gear-model';

const item: AdminGearItem = {
  id: 'headlamp',
  nameEn: 'Headlamp',
  nameMn: null,
  whyEn: 'Dark nights.',
  whyMn: null,
  priceCents: 1800,
  photoUrl: 'https://abc.public.blob.vercel-storage.com/gear/headlamp/old-xyz.webp',
  merch: false,
  essential: false,
  regions: [],
  seasons: [],
  interests: [],
  active: true,
  sortOrder: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.123Z',
};

const NEW_URL = 'https://abc.public.blob.vercel-storage.com/gear/headlamp/lamp-abc.webp';
const jpeg = new File(['x'], 'My Lamp.JPG', { type: 'image/jpeg' });

function deps(overrides: Partial<GearUploadDeps> = {}): GearUploadDeps {
  return {
    prepare: vi.fn(async () => ({ blob: new Blob(['x']), width: 1600, height: 1200 })),
    putBlob: vi.fn(async () => ({ url: NEW_URL })),
    save: vi.fn(async (_id, body) => ({ ...item, photoUrl: body.photoUrl, updatedAt: '2026-12-01T10:05:00.000Z' })),
    discard: vi.fn(async () => ({ deleted: true })),
    ...overrides,
  };
}

describe('replaceGearPhoto', () => {
  it('uploads under gear/<id>/, saves the saved values with the new url, then discards the old blob', async () => {
    const d = deps();
    const saved = await replaceGearPhoto(jpeg, item, { deps: d });

    expect(d.putBlob).toHaveBeenCalledWith('gear/headlamp/my-lamp.webp', expect.any(Blob), expect.any(Function));
    expect(d.save).toHaveBeenCalledWith('headlamp', expect.objectContaining({
      photoUrl: NEW_URL,
      nameEn: 'Headlamp',
      priceCents: 1800,
      updatedAt: item.updatedAt,
    }));
    expect(d.discard).toHaveBeenCalledTimes(1);
    expect(d.discard).toHaveBeenCalledWith(item.photoUrl);
    expect(saved.photoUrl).toBe(NEW_URL);
  });

  it('does not discard anything when the item had no photo', async () => {
    const d = deps();
    await replaceGearPhoto(jpeg, { ...item, photoUrl: '' }, { deps: d });
    expect(d.discard).not.toHaveBeenCalled();
  });

  it('refuses a file that is not a JPG or PNG before doing anything', async () => {
    const d = deps();
    await expect(replaceGearPhoto(new File(['x'], 'a.gif', { type: 'image/gif' }), item, { deps: d })).rejects.toBeInstanceOf(
      UploadError,
    );
    expect(d.prepare).not.toHaveBeenCalled();
    expect(d.putBlob).not.toHaveBeenCalled();
  });

  it('changes nothing when the upload fails', async () => {
    const d = deps({ putBlob: vi.fn(async () => Promise.reject(new Error('network'))) });
    await expect(replaceGearPhoto(jpeg, item, { deps: d })).rejects.toBeInstanceOf(UploadError);
    expect(d.save).not.toHaveBeenCalled();
    expect(d.discard).not.toHaveBeenCalled();
  });

  it('deletes the new blob, keeps the old one and rethrows when the save fails', async () => {
    const stale = new ApiError(409, 'STALE_GEAR', 'changed');
    const d = deps({ save: vi.fn(async () => Promise.reject(stale)) });
    await expect(replaceGearPhoto(jpeg, item, { deps: d })).rejects.toBe(stale);
    expect(d.discard).toHaveBeenCalledTimes(1);
    expect(d.discard).toHaveBeenCalledWith(NEW_URL);
  });

  it('still returns the saved item when deleting the old blob fails', async () => {
    const d = deps({ discard: vi.fn(async () => Promise.reject(new Error('blob down'))) });
    await expect(replaceGearPhoto(jpeg, item, { deps: d })).resolves.toMatchObject({ photoUrl: NEW_URL });
  });

  it('still reports the save error when deleting the new blob fails too', async () => {
    const failure = new ApiError(500, 'INTERNAL_ERROR', 'boom');
    const d = deps({
      save: vi.fn(async () => Promise.reject(failure)),
      discard: vi.fn(async () => Promise.reject(new Error('blob down'))),
    });
    await expect(replaceGearPhoto(jpeg, item, { deps: d })).rejects.toBe(failure);
  });

  it('reports each stage in order', async () => {
    const stages: string[] = [];
    await replaceGearPhoto(jpeg, item, { deps: deps(), onProgress: (stage) => stages.push(stage) });
    expect(stages).toEqual(['preparing', 'uploading', 'saving']);
  });
});

describe('error helpers', () => {
  it('recognises a stale save', () => {
    expect(isStale(new ApiError(409, 'STALE_GEAR', 'x'))).toBe(true);
    expect(isStale(new ApiError(409, 'GEAR_ID_TAKEN', 'x'))).toBe(false);
    expect(isStale(new Error('x'))).toBe(false);
  });

  it('gives staff a message for every kind of failure', () => {
    expect(gearErrorMessage(new ApiError(409, 'GEAR_ID_TAKEN', 'Another item already uses this id.'))).toBe(
      'Another item already uses this id.',
    );
    expect(gearErrorMessage(new ApiError(404, 'GEAR_NOT_FOUND', 'x'))).toContain('no longer exists');
    expect(gearErrorMessage(new UploadError('Too narrow'))).toBe('Too narrow');
    expect(gearErrorMessage(new Error('internal detail'))).toBe('Something went wrong. Try again.');
  });
});

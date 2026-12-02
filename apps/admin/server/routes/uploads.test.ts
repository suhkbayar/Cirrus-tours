import { createRouter } from '@cirrus/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// No database and no Blob store: every call that leaves the process is stubbed. The token is never read from the
// environment; the tests set a fake one with vi.stubEnv.
vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  deletePhoto: vi.fn(),
  setTourVideo: vi.fn(),
  clearTourVideo: vi.fn(),
}));
vi.mock('@vercel/blob', () => ({ del: vi.fn() }));
vi.mock('@vercel/blob/client', () => ({ handleUpload: vi.fn() }));
vi.mock('../lib/upload-target.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/upload-target.js')>()),
  uploadTargetExists: vi.fn(),
  blobUrlInUse: vi.fn(),
}));

import { AdminTourError, clearTourVideo, deletePhoto, setTourVideo } from '@cirrus/db';
import { del } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
import { blobUrlInUse, uploadTargetExists } from '../lib/upload-target.js';
import { registerUploads } from './uploads.js';

const tourId = '3f1c2b9e-8a4d-4c1e-9b7a-2d5e6f708192';
const photoId = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const blobUrl = `https://abc123.public.blob.vercel-storage.com/tours/${tourId}/gobi-Xy12Ab.webp`;

/** A router with a stub session guard: any x-test-role header signs in, none means signed out. */
function send(method: string, path: string, body?: unknown, role: string | null = 'staff') {
  const router = createRouter();
  router.use('/api/admin', (context) => {
    if (!context.request.headers.get('x-test-role')) return new Response('unauthenticated', { status: 401 });
  });
  registerUploads(router);
  const headers: Record<string, string> = {};
  if (role) headers['x-test-role'] = role;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return router.handle(
    new Request(`http://localhost${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
  );
}

function tokenEvent(pathname: string, overrides: Record<string, unknown> = {}) {
  return { type: 'blob.generate-client-token', payload: { pathname, multipart: false, clientPayload: null }, ...overrides };
}

describe('photo upload routes (stubbed Blob and database)', () => {
  beforeEach(() => {
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'test-token-not-real');
    // Behaves like the real handleUpload: asks onBeforeGenerateToken for the options, then returns a token.
    vi.mocked(handleUpload).mockImplementation((async ({ body, onBeforeGenerateToken }) => {
      if (body.type !== 'blob.generate-client-token') throw new Error('unexpected event');
      const { pathname, clientPayload, multipart } = body.payload;
      await onBeforeGenerateToken(pathname, clientPayload, multipart);
      return { type: 'blob.generate-client-token', clientToken: 'client-token' };
    }) as typeof handleUpload);
    vi.mocked(uploadTargetExists).mockResolvedValue(true);
    vi.mocked(blobUrlInUse).mockResolvedValue(false);
    vi.mocked(del).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('POST /api/admin/uploads (token route)', () => {
    it('answers 401 without a session and touches nothing', async () => {
      const response = await send('POST', '/api/admin/uploads', tokenEvent(`tours/${tourId}/a.webp`), null);
      expect(response.status).toBe(401);
      expect(handleUpload).not.toHaveBeenCalled();
    });

    it('answers 503 UPLOADS_NOT_CONFIGURED without the token, logging only the variable name', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '');
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const response = await send('POST', '/api/admin/uploads', tokenEvent(`tours/${tourId}/a.webp`));
      expect(response.status).toBe(503);
      expect((await response.json()).error.code).toBe('UPLOADS_NOT_CONFIGURED');
      expect(spy).toHaveBeenCalledWith(expect.stringContaining('BLOB_READ_WRITE_TOKEN'));
      expect(handleUpload).not.toHaveBeenCalled();
    });

    it('returns the client token and asks for webp only, 8 MB and a random suffix', async () => {
      const response = await send('POST', '/api/admin/uploads', tokenEvent(`tours/${tourId}/gobi.webp`));
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({ type: 'blob.generate-client-token', clientToken: 'client-token' });

      const options = vi.mocked(handleUpload).mock.calls[0][0];
      await expect(options.onBeforeGenerateToken(`tours/${tourId}/gobi.webp`, null, false)).resolves.toEqual({
        allowedContentTypes: ['image/webp'],
        maximumSizeInBytes: 8 * 1024 * 1024,
        addRandomSuffix: true,
      });
      expect(options).not.toHaveProperty('onUploadCompleted');
      expect(uploadTargetExists).toHaveBeenCalledWith({ kind: 'tours', id: tourId, file: 'gobi.webp' });
    });

    it('asks for MP4 only and 50 MB for a tour clip', async () => {
      const response = await send('POST', '/api/admin/uploads', tokenEvent(`tours/${tourId}/gobi.mp4`));
      expect(response.status).toBe(200);
      const options = vi.mocked(handleUpload).mock.calls[0][0];
      await expect(options.onBeforeGenerateToken(`tours/${tourId}/gobi.mp4`, null, true)).resolves.toEqual({
        allowedContentTypes: ['video/mp4'],
        maximumSizeInBytes: 50 * 1024 * 1024,
        addRandomSuffix: true,
      });
    });

    it('keeps the photo limits for an .mp4 name under gear/', async () => {
      await send('POST', '/api/admin/uploads', tokenEvent('gear/headlamp/lamp.mp4'));
      const options = vi.mocked(handleUpload).mock.calls[0][0];
      await expect(options.onBeforeGenerateToken('gear/headlamp/lamp.mp4', null, false)).resolves.toMatchObject({
        allowedContentTypes: ['image/webp'],
      });
    });

    it('accepts a gear path for a gear item that exists', async () => {
      const response = await send('POST', '/api/admin/uploads', tokenEvent('gear/headlamp/lamp.webp'));
      expect(response.status).toBe(200);
      expect(uploadTargetExists).toHaveBeenCalledWith({ kind: 'gear', id: 'headlamp', file: 'lamp.webp' });
    });

    it.each([
      ['a body that is not JSON-shaped for this route', { hello: 'world' }],
      ['an upload-completed event', { type: 'blob.upload-completed', payload: { blob: {} } }],
      ['a presigned-url event', tokenEvent('x', { type: 'blob.generate-presigned-url' })],
      ['a missing pathname', { type: 'blob.generate-client-token', payload: {} }],
    ])('answers 422 for %s', async (_name, body) => {
      const response = await send('POST', '/api/admin/uploads', body);
      expect(response.status).toBe(422);
      expect(handleUpload).not.toHaveBeenCalled();
    });

    it.each([
      ['another prefix', `uploads/${tourId}/a.webp`],
      ['no prefix', 'a.webp'],
      ['a missing file name', `tours/${tourId}/`],
      ['a nested folder', `tours/${tourId}/x/a.webp`],
      ['a parent segment', `tours/${tourId}/../a.webp`],
      ['a double dot in the file name', `tours/${tourId}/a..webp`],
      ['spaces in the file name', `tours/${tourId}/my photo.webp`],
      ['a tour id that is not a uuid', 'tours/gobi/a.webp'],
      ['a gear id with capitals', 'gear/Head_Lamp/a.webp'],
      ['an over-long file name', `tours/${tourId}/${'a'.repeat(101)}.webp`],
    ])('answers 422 INVALID_UPLOAD_PATH for %s', async (_name, pathname) => {
      const response = await send('POST', '/api/admin/uploads', tokenEvent(pathname));
      expect(response.status).toBe(422);
      expect((await response.json()).error.code).toBe('INVALID_UPLOAD_PATH');
      expect(uploadTargetExists).not.toHaveBeenCalled();
    });

    it('answers 404 TOUR_NOT_FOUND when the tour does not exist', async () => {
      vi.mocked(uploadTargetExists).mockResolvedValue(false);
      const response = await send('POST', '/api/admin/uploads', tokenEvent(`tours/${tourId}/a.webp`));
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('TOUR_NOT_FOUND');
    });

    it('answers 404 GEAR_NOT_FOUND when the gear item does not exist', async () => {
      vi.mocked(uploadTargetExists).mockResolvedValue(false);
      const response = await send('POST', '/api/admin/uploads', tokenEvent('gear/nope/a.webp'));
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('GEAR_NOT_FOUND');
    });
  });

  describe('DELETE /api/admin/photos/:id', () => {
    it('answers 401 without a session', async () => {
      const response = await send('DELETE', `/api/admin/photos/${photoId}`, undefined, null);
      expect(response.status).toBe(401);
      expect(deletePhoto).not.toHaveBeenCalled();
    });

    it('answers 404 for a malformed id without touching the database', async () => {
      const response = await send('DELETE', '/api/admin/photos/abc');
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('PHOTO_NOT_FOUND');
      expect(deletePhoto).not.toHaveBeenCalled();
    });

    it('maps a missing photo to 404 and deletes no blob', async () => {
      vi.mocked(deletePhoto).mockRejectedValue(new AdminTourError('PHOTO_NOT_FOUND', 'Photo not found.'));
      const response = await send('DELETE', `/api/admin/photos/${photoId}`);
      expect(response.status).toBe(404);
      expect(del).not.toHaveBeenCalled();
    });

    it('deletes the row first and the blob second', async () => {
      const order: string[] = [];
      vi.mocked(deletePhoto).mockImplementation(async () => {
        order.push('row');
        return { url: blobUrl };
      });
      vi.mocked(del).mockImplementation(async () => {
        order.push('blob');
      });
      const response = await send('DELETE', `/api/admin/photos/${photoId}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({ url: blobUrl, blobDeleted: true });
      expect(order).toEqual(['row', 'blob']);
      expect(del).toHaveBeenCalledWith(blobUrl);
    });

    it('keeps the blob when another row (a duplicated tour) still uses the URL', async () => {
      vi.mocked(deletePhoto).mockResolvedValue({ url: blobUrl });
      vi.mocked(blobUrlInUse).mockResolvedValue(true);
      const response = await send('DELETE', `/api/admin/photos/${photoId}`);
      expect(await response.json()).toEqual({ url: blobUrl, blobDeleted: false });
      expect(del).not.toHaveBeenCalled();
    });

    it.each([
      ['a seeded photo on another host', 'https://images.example.com/tours/a.webp'],
      ['a Blob URL outside tours/ and gear/', 'https://abc123.public.blob.vercel-storage.com/other/a.webp'],
      ['a lookalike host', 'https://blob.vercel-storage.com.evil.example/tours/x/a.webp'],
      ['a relative path', '/images/a.webp'],
    ])('never deletes %s', async (_name, url) => {
      vi.mocked(deletePhoto).mockResolvedValue({ url });
      const response = await send('DELETE', `/api/admin/photos/${photoId}`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ url, blobDeleted: false });
      expect(del).not.toHaveBeenCalled();
    });

    it('still answers 200 when the blob delete fails, logging no token', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(deletePhoto).mockResolvedValue({ url: blobUrl });
      vi.mocked(del).mockRejectedValue(new Error('store unavailable'));
      const response = await send('DELETE', `/api/admin/photos/${photoId}`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ url: blobUrl, blobDeleted: false });
      const logged = JSON.stringify(spy.mock.calls);
      expect(logged).toContain('store unavailable');
      expect(logged).not.toContain('test-token-not-real');
    });

    it('still answers 200 when the in-use check fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(deletePhoto).mockResolvedValue({ url: blobUrl });
      vi.mocked(blobUrlInUse).mockRejectedValue(new Error('db down'));
      const response = await send('DELETE', `/api/admin/photos/${photoId}`);
      expect(response.status).toBe(200);
      expect(del).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/admin/uploads/discard', () => {
    it('answers 401 without a session', async () => {
      const response = await send('POST', '/api/admin/uploads/discard', { url: blobUrl }, null);
      expect(response.status).toBe(401);
      expect(del).not.toHaveBeenCalled();
    });

    it('answers 503 without the token', async () => {
      vi.stubEnv('BLOB_READ_WRITE_TOKEN', '');
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const response = await send('POST', '/api/admin/uploads/discard', { url: blobUrl });
      expect(response.status).toBe(503);
      expect(del).not.toHaveBeenCalled();
    });

    it('deletes an unused uploaded blob', async () => {
      const response = await send('POST', '/api/admin/uploads/discard', { url: blobUrl });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ deleted: true });
      expect(del).toHaveBeenCalledWith(blobUrl);
    });

    it('answers 409 BLOB_IN_USE when a row uses the blob', async () => {
      vi.mocked(blobUrlInUse).mockResolvedValue(true);
      const response = await send('POST', '/api/admin/uploads/discard', { url: blobUrl });
      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe('BLOB_IN_USE');
      expect(del).not.toHaveBeenCalled();
    });

    it.each([
      ['a foreign host', 'https://images.example.com/tours/a.webp'],
      ['a Blob URL outside tours/ and gear/', 'https://abc123.public.blob.vercel-storage.com/secret/a.webp'],
    ])('answers 422 INVALID_BLOB_URL for %s', async (_name, url) => {
      const response = await send('POST', '/api/admin/uploads/discard', { url });
      expect(response.status).toBe(422);
      expect((await response.json()).error.code).toBe('INVALID_BLOB_URL');
      expect(del).not.toHaveBeenCalled();
    });

    it('answers 422 for a body without a URL', async () => {
      const response = await send('POST', '/api/admin/uploads/discard', {});
      expect(response.status).toBe(422);
    });

    it('reports deleted:false when the delete fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(del).mockRejectedValue(new Error('store unavailable'));
      const response = await send('POST', '/api/admin/uploads/discard', { url: blobUrl });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ deleted: false });
    });
  });

  describe('tour clip routes', () => {
    const clip = { url: `https://abc123.public.blob.vercel-storage.com/tours/${tourId}/new-Ab12.mp4`, posterUrl: `https://abc123.public.blob.vercel-storage.com/tours/${tourId}/new-poster-Cd34.webp` };
    const old = { url: `https://abc123.public.blob.vercel-storage.com/tours/${tourId}/old-Ef56.mp4`, posterUrl: `https://abc123.public.blob.vercel-storage.com/tours/${tourId}/old-poster-Gh78.webp` };

    it('answers 401 without a session', async () => {
      expect((await send('PUT', `/api/admin/tours/${tourId}/video`, clip, null)).status).toBe(401);
      expect((await send('DELETE', `/api/admin/tours/${tourId}/video`, undefined, null)).status).toBe(401);
      expect(setTourVideo).not.toHaveBeenCalled();
      expect(clearTourVideo).not.toHaveBeenCalled();
    });

    it('saves the clip and deletes the files of the clip it replaced', async () => {
      vi.mocked(setTourVideo).mockResolvedValue({ video: clip, previous: old });
      const response = await send('PUT', `/api/admin/tours/${tourId}/video`, clip);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ video: clip });
      expect(setTourVideo).toHaveBeenCalledWith(tourId, clip);
      expect(vi.mocked(del).mock.calls.map(([url]) => url)).toEqual([old.url, old.posterUrl]);
    });

    it('keeps the replaced files while another tour still uses them', async () => {
      vi.mocked(setTourVideo).mockResolvedValue({ video: clip, previous: old });
      vi.mocked(blobUrlInUse).mockResolvedValue(true);
      expect((await send('PUT', `/api/admin/tours/${tourId}/video`, clip)).status).toBe(200);
      expect(del).not.toHaveBeenCalled();
    });

    it('answers 422 for a body without URLs, and 404 for a malformed id', async () => {
      expect((await send('PUT', `/api/admin/tours/${tourId}/video`, { url: clip.url })).status).toBe(422);
      expect((await send('PUT', '/api/admin/tours/nope/video', clip)).status).toBe(404);
      expect(setTourVideo).not.toHaveBeenCalled();
    });

    it('maps a missing tour to 404', async () => {
      vi.mocked(setTourVideo).mockRejectedValue(new AdminTourError('TOUR_NOT_FOUND', 'Tour not found.'));
      const response = await send('PUT', `/api/admin/tours/${tourId}/video`, clip);
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('TOUR_NOT_FOUND');
    });

    it('clears the clip first and then deletes both of its files', async () => {
      vi.mocked(clearTourVideo).mockResolvedValue(old);
      const response = await send('DELETE', `/api/admin/tours/${tourId}/video`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ video: null });
      expect(vi.mocked(del).mock.calls.map(([url]) => url)).toEqual([old.url, old.posterUrl]);
    });

    it('deletes no file when the tour had no clip', async () => {
      vi.mocked(clearTourVideo).mockResolvedValue(null);
      expect((await send('DELETE', `/api/admin/tours/${tourId}/video`)).status).toBe(200);
      expect(del).not.toHaveBeenCalled();
    });
  });
});

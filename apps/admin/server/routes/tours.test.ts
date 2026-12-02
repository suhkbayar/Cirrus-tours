import { createRouter } from '@cirrus/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

// No database: every @cirrus/db function the routes call is stubbed. The real queries are tested in
// packages/db/src/admin-tours.test.ts.
vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  listAdminTours: vi.fn(),
  createTour: vi.fn(),
  getAdminTour: vi.fn(),
  updateTour: vi.fn(),
  archiveTour: vi.fn(),
  publishTour: vi.fn(),
  unpublishTour: vi.fn(),
  duplicateTour: vi.fn(),
  restoreTour: vi.fn(),
  createDeparture: vi.fn(),
  updateDeparture: vi.fn(),
  deleteDeparture: vi.fn(),
  addPhoto: vi.fn(),
  reorderPhotos: vi.fn(),
  updatePhoto: vi.fn(),
}));

import {
  ADMIN_TOUR_ERROR_STATUS,
  AdminTourError,
  STALE_TOUR_MESSAGE,
  archiveTour,
  createTour,
  deleteDeparture,
  getAdminTour,
  listAdminTours,
  publishTour,
  updateDeparture,
  updateTour,
  type AdminTourErrorCode,
} from '@cirrus/db';
import { registerTours } from './tours.js';

const id = '3f1c2b9e-8a4d-4c1e-9b7a-2d5e6f708192';

/** A router with a stub session guard: any x-test-role header signs in, none means signed out. */
function testRouter() {
  const router = createRouter();
  router.use('/api/admin', (context) => {
    const role = context.request.headers.get('x-test-role');
    if (!role) return new Response('unauthenticated', { status: 401 });
    context.locals.user = { id: `user-${role}`, name: 'Test', email: 'test@example.com', role };
  });
  registerTours(router);
  return router;
}

function send(method: string, path: string, body?: unknown, role: string | null = 'staff') {
  const headers: Record<string, string> = {};
  if (role) headers['x-test-role'] = role;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return testRouter().handle(
    new Request(`http://localhost${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
  );
}

const validDocument = {
  updatedAt: '2026-12-01T10:00:00.123Z',
  slug: 'gobi-desert',
  region: 'gobi',
  days: 5,
  seasons: ['summer'],
  difficulty: null,
  maxGroup: 12,
  nameEn: 'Gobi Desert',
  typeEn: 'Desert',
  timingEn: 'Summer',
  introductionEn: 'Intro',
  priceFromCents: null,
  inclusions: [{ kind: 'included', textEn: 'Meals' }],
  itinerary: [{ titleEn: 'Day 1', descriptionEn: 'Drive', meals: ['lunch'] }],
};

describe('admin tour routes (stubbed database)', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('answers 401 when signed out and calls nothing', async () => {
    const response = await send('GET', '/api/admin/tours', undefined, null);
    expect(response.status).toBe(401);
    expect(listAdminTours).not.toHaveBeenCalled();
  });

  it('lists tours uncached and passes the status filter', async () => {
    vi.mocked(listAdminTours).mockResolvedValue([]);
    const response = await send('GET', '/api/admin/tours?status=archived');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual([]);
    expect(listAdminTours).toHaveBeenCalledWith({ status: 'archived' });
  });

  it('rejects an unknown status filter with 422', async () => {
    const response = await send('GET', '/api/admin/tours?status=deleted');
    expect(response.status).toBe(422);
    expect((await response.json()).error.fields).toHaveProperty('status');
    expect(listAdminTours).not.toHaveBeenCalled();
  });

  it('creates a tour with 201', async () => {
    vi.mocked(createTour).mockResolvedValue({ id } as never);
    const response = await send('POST', '/api/admin/tours', { nameEn: ' Gobi ', region: 'gobi', days: 4, status: 'published' });
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(createTour).toHaveBeenCalledWith({ nameEn: 'Gobi', region: 'gobi', days: 4 });
  });

  it('starts a tour in the first region when the body has none', async () => {
    vi.mocked(createTour).mockResolvedValue({ id } as never);
    const response = await send('POST', '/api/admin/tours', { nameEn: 'Gobi', days: 4 });
    expect(response.status).toBe(201);
    expect(createTour).toHaveBeenCalledWith({ nameEn: 'Gobi', region: 'gobi', days: 4 });
  });

  it('answers 422 with fields for an invalid create body', async () => {
    const response = await send('POST', '/api/admin/tours', { nameEn: '', region: 'mars', days: 0 });
    expect(response.status).toBe(422);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(error.fields).sort()).toEqual(['days', 'nameEn', 'region']);
    expect(createTour).not.toHaveBeenCalled();
  });

  it('passes the PUT document with defaults filled and unknown keys stripped', async () => {
    vi.mocked(updateTour).mockResolvedValue({ id } as never);
    const response = await send('PUT', `/api/admin/tours/${id}`, { ...validDocument, status: 'published', publishedAt: null });
    expect(response.status).toBe(200);
    const [calledId, input] = vi.mocked(updateTour).mock.calls[0];
    expect(calledId).toBe(id);
    expect(input).not.toHaveProperty('status');
    expect(input).not.toHaveProperty('publishedAt');
    expect(input.itinerary[0]).toMatchObject({ titleEn: 'Day 1', titleMn: null, photoId: null, daysLabelEn: '' });
    expect(input.itinerary[0]).not.toHaveProperty('id');
  });

  it('answers 422 for a PUT without updatedAt', async () => {
    const withoutUpdatedAt: Partial<typeof validDocument> = { ...validDocument };
    delete withoutUpdatedAt.updatedAt;
    const response = await send('PUT', `/api/admin/tours/${id}`, withoutUpdatedAt);
    expect(response.status).toBe(422);
    expect((await response.json()).error.fields).toHaveProperty('updatedAt');
  });

  it('maps a stale save to 409 STALE_TOUR with the exact message', async () => {
    vi.mocked(updateTour).mockRejectedValue(new AdminTourError('STALE_TOUR', STALE_TOUR_MESSAGE));
    const response = await send('PUT', `/api/admin/tours/${id}`, validDocument);
    expect(response.status).toBe(409);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: { code: 'STALE_TOUR', message: STALE_TOUR_MESSAGE } });
  });

  it.each(Object.entries(ADMIN_TOUR_ERROR_STATUS) as [AdminTourErrorCode, number][])(
    'maps %s to %i',
    async (code, status) => {
      vi.mocked(publishTour).mockRejectedValue(new AdminTourError(code, `msg ${code}`, { nameEn: 'Required' }));
      const response = await send('POST', `/api/admin/tours/${id}/publish`);
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ error: { code, message: `msg ${code}`, fields: { nameEn: 'Required' } } });
    },
  );

  it('answers a generic 500 for other errors, without their text', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getAdminTour).mockRejectedValue(new Error('connection to secret-host failed'));
    const response = await send('GET', `/api/admin/tours/${id}`);
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('secret-host');
    spy.mockRestore();
  });

  it.each([
    ['GET', '/api/admin/tours/not-a-uuid', 'TOUR_NOT_FOUND'],
    ['DELETE', '/api/admin/departures/123', 'DEPARTURE_NOT_FOUND'],
  ])('answers 404 for a malformed id: %s %s', async (method, path, code) => {
    const response = await send(method, path);
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe(code);
    expect(getAdminTour).not.toHaveBeenCalled();
  });

  it('archives on DELETE /tours/:id', async () => {
    vi.mocked(archiveTour).mockResolvedValue({ id, status: 'archived' } as never);
    const response = await send('DELETE', `/api/admin/tours/${id}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'archived' });
  });

  it('answers 204 no-store when a departure is deleted', async () => {
    vi.mocked(deleteDeparture).mockResolvedValue(undefined);
    const response = await send('DELETE', `/api/admin/departures/${id}`);
    expect(response.status).toBe(204);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects an empty departure patch with 422', async () => {
    const response = await send('PATCH', `/api/admin/departures/${id}`, {});
    expect(response.status).toBe(422);
    expect(updateDeparture).not.toHaveBeenCalled();
  });

  it('patches only the departure keys that were sent', async () => {
    vi.mocked(updateDeparture).mockResolvedValue({ id } as never);
    const response = await send('PATCH', `/api/admin/departures/${id}`, { capacity: 9 });
    expect(response.status).toBe(200);
    expect(updateDeparture).toHaveBeenCalledWith(id, { capacity: 9 });
  });

  it('rejects a photo without English alt text', async () => {
    const response = await send('POST', `/api/admin/tours/${id}/photos`, { url: 'https://example.com/a.webp', width: 10, height: 10, altEn: ' ' });
    expect(response.status).toBe(422);
    expect((await response.json()).error.fields).toHaveProperty('altEn');
  });
});

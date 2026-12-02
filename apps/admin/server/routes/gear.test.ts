import { createRouter } from '@cirrus/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

// No database: every @cirrus/db function the routes call is stubbed. The real queries are tested in
// packages/db/src/admin-gear.test.ts.
vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  listAdminGear: vi.fn(),
  createGear: vi.fn(),
  updateGear: vi.fn(),
  setGearActive: vi.fn(),
  reorderGear: vi.fn(),
}));

import {
  ADMIN_GEAR_ERROR_STATUS,
  AdminGearError,
  STALE_GEAR_MESSAGE,
  createGear,
  listAdminGear,
  reorderGear,
  setGearActive,
  updateGear,
  type AdminGearErrorCode,
} from '@cirrus/db';
import { registerGear } from './gear.js';

/** A router with a stub session guard: any x-test-role header signs in, none means signed out. */
function testRouter() {
  const router = createRouter();
  router.use('/api/admin', (context) => {
    const role = context.request.headers.get('x-test-role');
    if (!role) return new Response('unauthenticated', { status: 401 });
    context.locals.user = { id: `user-${role}`, name: 'Test', email: 'test@example.com', role };
  });
  registerGear(router);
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

const newItem = { id: 'headlamp', nameEn: 'Headlamp', whyEn: 'Dark nights.', priceCents: 1800 };
const edit = {
  nameEn: 'Headlamp',
  whyEn: 'Dark nights.',
  priceCents: 1900,
  photoUrl: 'https://example.com/h.jpg',
  updatedAt: '2026-12-01T10:00:00.123Z',
};

describe('admin gear routes (stubbed database)', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('answers 401 when signed out and calls nothing', async () => {
    for (const [method, path] of [
      ['GET', '/api/admin/gear'],
      ['POST', '/api/admin/gear'],
      ['PUT', '/api/admin/gear/order'],
      ['PUT', '/api/admin/gear/headlamp'],
      ['PATCH', '/api/admin/gear/headlamp'],
    ] as const) {
      expect((await send(method, path, method === 'GET' ? undefined : {}, null)).status).toBe(401);
    }
    expect(listAdminGear).not.toHaveBeenCalled();
    expect(createGear).not.toHaveBeenCalled();
  });

  it('lets staff and owners in, and lists uncached', async () => {
    vi.mocked(listAdminGear).mockResolvedValue([]);
    for (const role of ['staff', 'owner']) {
      const response = await send('GET', '/api/admin/gear', undefined, role);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual([]);
    }
  });

  it('creates an item with 201 and defaults filled in', async () => {
    vi.mocked(createGear).mockResolvedValue({ id: 'headlamp' } as never);
    const response = await send('POST', '/api/admin/gear', { ...newItem, nameEn: ' Headlamp ', active: true });
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const input = vi.mocked(createGear).mock.calls[0][0];
    expect(input).toMatchObject({ id: 'headlamp', nameEn: 'Headlamp', merch: false, regions: [], photoUrl: '' });
    expect(input).not.toHaveProperty('active');
  });

  it.each([
    ['too short', 'a'],
    ['uppercase', 'Headlamp'],
    ['a space', 'head lamp'],
    ['a leading hyphen', '-lamp'],
    ['the reserved word order', 'order'],
    ['too long', 'a'.repeat(41)],
  ])('rejects an id with %s as 422 with fields.id', async (_label, id) => {
    const response = await send('POST', '/api/admin/gear', { ...newItem, id });
    expect(response.status).toBe(422);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.fields).toHaveProperty('id');
    expect(createGear).not.toHaveBeenCalled();
  });

  it('rejects a negative or fractional price and unknown tags', async () => {
    for (const body of [
      { ...newItem, priceCents: -5 },
      { ...newItem, priceCents: 9.5 },
      { ...newItem, regions: ['mars'] },
      { ...newItem, nameEn: '' },
    ]) {
      expect((await send('POST', '/api/admin/gear', body)).status).toBe(422);
    }
    expect(createGear).not.toHaveBeenCalled();
  });

  it('answers 409 GEAR_ID_TAKEN for a duplicate id', async () => {
    vi.mocked(createGear).mockRejectedValue(
      new AdminGearError('GEAR_ID_TAKEN', 'Another item already uses this id.', { id: 'Already taken' }),
    );
    const response = await send('POST', '/api/admin/gear', newItem);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: 'GEAR_ID_TAKEN', message: 'Another item already uses this id.', fields: { id: 'Already taken' } },
    });
  });

  it('updates an item by id and ignores an id in the body', async () => {
    vi.mocked(updateGear).mockResolvedValue({ id: 'headlamp' } as never);
    const response = await send('PUT', '/api/admin/gear/headlamp', { ...edit, id: 'other' });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(updateGear).toHaveBeenCalledTimes(1);
    const [id, input] = vi.mocked(updateGear).mock.calls[0];
    expect(id).toBe('headlamp');
    expect(input).toMatchObject({ priceCents: 1900, updatedAt: edit.updatedAt });
    expect(input).not.toHaveProperty('id');
  });

  it('requires updatedAt on update', async () => {
    const response = await send('PUT', '/api/admin/gear/headlamp', { ...edit, updatedAt: undefined });
    expect(response.status).toBe(422);
    expect((await response.json()).error.fields).toHaveProperty('updatedAt');
    expect(updateGear).not.toHaveBeenCalled();
  });

  it('answers 409 STALE_GEAR for a stale update', async () => {
    vi.mocked(updateGear).mockRejectedValue(new AdminGearError('STALE_GEAR', STALE_GEAR_MESSAGE));
    const response = await send('PUT', '/api/admin/gear/headlamp', edit);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toEqual({ code: 'STALE_GEAR', message: STALE_GEAR_MESSAGE });
  });

  it('answers 404 for an unknown id and for an id that cannot exist', async () => {
    vi.mocked(updateGear).mockRejectedValue(new AdminGearError('GEAR_NOT_FOUND', 'Gear item not found.'));
    const unknown = await send('PUT', '/api/admin/gear/ghost', edit);
    expect(unknown.status).toBe(404);
    expect((await unknown.json()).error.code).toBe('GEAR_NOT_FOUND');

    vi.mocked(updateGear).mockClear();
    const malformed = await send('PUT', '/api/admin/gear/Not%20An%20Id', edit);
    expect(malformed.status).toBe(404);
    expect(updateGear).not.toHaveBeenCalled();
  });

  it('toggles active with PATCH { active }', async () => {
    vi.mocked(setGearActive).mockResolvedValue({ id: 'headlamp', active: false } as never);
    const response = await send('PATCH', '/api/admin/gear/headlamp', { active: false });
    expect(response.status).toBe(200);
    expect(setGearActive).toHaveBeenCalledWith('headlamp', false);

    const invalid = await send('PATCH', '/api/admin/gear/headlamp', { active: 'no' });
    expect(invalid.status).toBe(422);
    expect(setGearActive).toHaveBeenCalledTimes(1);
  });

  it('answers 422 PHOTO_REQUIRED when activating an item without a photo', async () => {
    vi.mocked(setGearActive).mockRejectedValue(
      new AdminGearError('PHOTO_REQUIRED', 'Upload a photo before the item can be active.'),
    );
    const response = await send('PATCH', '/api/admin/gear/headlamp', { active: true });
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe('PHOTO_REQUIRED');
  });

  it('routes PUT /order to the reorder, not to /:id', async () => {
    vi.mocked(reorderGear).mockResolvedValue([]);
    const response = await send('PUT', '/api/admin/gear/order', { ids: ['b1', 'a1'] });
    expect(response.status).toBe(200);
    expect(reorderGear).toHaveBeenCalledWith(['b1', 'a1']);
    expect(updateGear).not.toHaveBeenCalled();

    expect((await send('PUT', '/api/admin/gear/order', { ids: [] })).status).toBe(422);
    expect(reorderGear).toHaveBeenCalledTimes(1);
  });

  it('answers 405 with an Allow header for a method that is not registered', async () => {
    const collection = await send('DELETE', '/api/admin/gear');
    expect(collection.status).toBe(405);
    expect(collection.headers.get('allow')).toBe('GET, POST');

    const item = await send('DELETE', '/api/admin/gear/headlamp');
    expect(item.status).toBe(405);
    expect(item.headers.get('allow')).toBe('PUT, PATCH');
  });

  it('does not leak the text of an unexpected failure', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(listAdminGear).mockRejectedValue(new Error('connection to db.internal refused'));
    const response = await send('GET', '/api/admin/gear');
    spy.mockRestore();
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('db.internal');
  });

  it('keeps the status of every AdminGearError code', () => {
    for (const code of Object.keys(ADMIN_GEAR_ERROR_STATUS) as AdminGearErrorCode[]) {
      expect(new AdminGearError(code, 'x').status).toBe(ADMIN_GEAR_ERROR_STATUS[code]);
    }
  });
});

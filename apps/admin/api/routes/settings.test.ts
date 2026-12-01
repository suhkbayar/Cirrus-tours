import type { SiteSettings } from '@cirrus/db/types';
import { createRouter } from '@cirrus/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// These tests never touch the database: the two functions that do are stubbed. The real-session tests
// live in settings.session.test.ts, because this mock applies to the whole file.
vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
}));

import { getSettings, updateSettings } from '@cirrus/db';
import { registerSettings } from './settings.js';

const all: SiteSettings = {
  inquiryEmail: 'hello@example.com',
  whatsappNumber: '97699112233',
  messengerPage: 'cirrus.tours',
  notifyEmails: ['ops@example.com'],
  bankTransferDetails: 'Bank: Test Bank',
  adminUrl: 'https://admin.example.com',
  siteUrl: 'https://www.example.com',
};

/** A router with a stub session guard: the x-test-role header picks owner or staff, and none means signed out. */
function testRouter() {
  const router = createRouter();
  router.use('/api/admin', (context) => {
    const role = context.request.headers.get('x-test-role');
    if (!role) return new Response('unauthenticated', { status: 401 });
    context.locals.user = { id: `user-${role}`, name: 'Test', email: 'test@example.com', role };
  });
  registerSettings(router);
  return router;
}

function send(method: 'GET' | 'PUT', role: 'owner' | 'staff' | null, body?: unknown) {
  const headers: Record<string, string> = {};
  if (role) headers['x-test-role'] = role;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return testRouter().handle(
    new Request('http://localhost/api/admin/settings', {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

describe('admin settings routes (stubbed database)', () => {
  beforeEach(() => {
    vi.mocked(getSettings).mockResolvedValue(all);
    vi.mocked(updateSettings).mockResolvedValue(all);
  });

  afterEach(() => {
    vi.mocked(getSettings).mockReset();
    vi.mocked(updateSettings).mockReset();
  });

  it('lets staff read every key, flat and uncached', async () => {
    const response = await send('GET', 'staff');

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(all);
  });

  it('gives staff 403 on PUT and writes nothing, even for a valid body', async () => {
    const response = await send('PUT', 'staff', { whatsappNumber: '97699112233' });

    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe('FORBIDDEN');
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('gives staff 403 on PUT before reading the body, so an invalid body is still 403', async () => {
    const response = await send('PUT', 'staff', { whatsappNumber: 'abc' });

    expect(response.status).toBe(403);
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('lets an owner PUT: validates, passes the patch and the user id, and returns all settings', async () => {
    const response = await send('PUT', 'owner', { whatsappNumber: '97699112233', messengerPage: '  page  ' });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(all);
    // The body is parsed, so the patch is trimmed. Only the keys sent are passed.
    expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ whatsappNumber: '97699112233', messengerPage: 'page' }, 'user-owner');
  });

  it.each([
    ['inquiryEmail', 'not-an-email'],
    ['whatsappNumber', '+97699112233'],
    ['notifyEmails', []],
    ['notifyEmails', ['a@example.com', 'b@example.com', 'c@example.com', 'd@example.com', 'e@example.com', 'f@example.com']],
    ['bankTransferDetails', 'x'.repeat(1001)],
    ['adminUrl', 'javascript:alert(1)'],
    ['siteUrl', 'example.com'],
    ['messengerPage', 'x'.repeat(101)],
  ])('answers an invalid %s with 422 and the field name in fields', async (key, value) => {
    const response = await send('PUT', 'owner', { [key]: value });
    const body = (await response.json()) as { error: { code: string; fields?: Record<string, string> } };

    expect(response.status).toBe(422);
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(body.error.fields ?? {})).toContain(key);
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('reports every invalid field at once', async () => {
    const response = await send('PUT', 'owner', { inquiryEmail: 'nope', whatsappNumber: 'abc' });
    const body = (await response.json()) as { error: { fields: Record<string, string> } };

    expect(response.status).toBe(422);
    expect(Object.keys(body.error.fields).sort()).toEqual(['inquiryEmail', 'whatsappNumber']);
  });

  it('answers an unknown key with 422', async () => {
    const response = await send('PUT', 'owner', { whatsappNumber: '97699112233', role: 'owner' });

    expect(response.status).toBe(422);
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('answers an empty object with 422', async () => {
    const response = await send('PUT', 'owner', {});

    expect(response.status).toBe(422);
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('answers a signed-out request with 401', async () => {
    expect((await send('GET', null)).status).toBe(401);
    expect((await send('PUT', null, { whatsappNumber: '97699112233' })).status).toBe(401);
    expect(updateSettings).not.toHaveBeenCalled();
  });
});

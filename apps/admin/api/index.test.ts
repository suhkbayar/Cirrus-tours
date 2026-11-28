import { describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', () => ({ pingDb: vi.fn() }));

import { GET } from './index.js';

describe('admin API entry', () => {
  it('returns 503 AUTH_NOT_CONFIGURED for an admin path', async () => {
    const response = await GET(new Request('http://localhost/api/admin/anything'));

    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toContain('application/json');
    const body = (await response.json()) as { error: { code: string; message: unknown } };
    expect(body.error.code).toBe('AUTH_NOT_CONFIGURED');
    expect(typeof body.error.message).toBe('string');
  });

  it('returns a JSON 404 in the shared error shape for an unknown path', async () => {
    const response = await GET(new Request('http://localhost/api/nope'));

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/json');
    const body = (await response.json()) as { error: { code: string; message: unknown } };
    expect(body.error.code).toBe('NOT_FOUND');
    expect(typeof body.error.message).toBe('string');
  });
});

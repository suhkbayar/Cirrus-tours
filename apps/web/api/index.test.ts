import { describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', () => ({ pingDb: vi.fn() }));

import { GET, POST } from './index.js';

describe('web API entry', () => {
  it('returns a JSON 404 in the shared error shape for an unknown path', async () => {
    const response = await GET(new Request('http://localhost/api/nope'));

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/json');
    const body = (await response.json()) as { error: { code: string; message: unknown } };
    expect(body.error.code).toBe('NOT_FOUND');
    expect(typeof body.error.message).toBe('string');
  });

  it('returns 405 with Allow: GET when POSTing to /api/health', async () => {
    const response = await POST(new Request('http://localhost/api/health', { method: 'POST' }));

    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';

// Keep the real exports (the auth tables are read when the API entry loads) and replace only pingDb.
vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  pingDb: vi.fn(),
}));

import { pingDb } from '@cirrus/db';
import { GET } from '../index.js';

const request = () => new Request('http://localhost/api/health');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/health', () => {
  it('returns 200 { ok: true, db: "ok" } when the database answers', async () => {
    vi.mocked(pingDb).mockResolvedValueOnce(undefined);

    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, db: 'ok' });
  });

  it('returns 503 { ok: false, db: "unavailable" } without error detail when the ping fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(pingDb).mockRejectedValueOnce(new Error('secret-host.neon.tech refused'));

    const response = await GET(request());
    const text = await response.text();

    expect(response.status).toBe(503);
    expect(JSON.parse(text)).toEqual({ ok: false, db: 'unavailable' });
    expect(text).not.toContain('secret-host');
    expect(text).not.toContain('refused');
  });
});

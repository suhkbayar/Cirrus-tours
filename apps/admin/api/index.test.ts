import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  pingDb: vi.fn(),
}));

import { DELETE, GET, PATCH, POST, PUT } from './index.js';

async function expectAuthNotConfigured(response: Response) {
  expect(response.status).toBe(503);
  expect(response.headers.get('content-type')).toContain('application/json');
  const text = await response.text();
  const body = JSON.parse(text) as { error: { code: string; message: string } };
  expect(body.error.code).toBe('AUTH_NOT_CONFIGURED');
  expect(typeof body.error.message).toBe('string');
  expect(text).not.toContain('at '); // no stack trace
}

describe('admin API entry', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('exports a handler for every method', () => {
    for (const handler of [GET, POST, PUT, PATCH, DELETE]) expect(typeof handler).toBe('function');
  });

  it('returns 503 AUTH_NOT_CONFIGURED for admin paths while the secret is missing', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expectAuthNotConfigured(await GET(new Request('http://localhost/api/admin/anything')));
    await expectAuthNotConfigured(await GET(new Request('http://localhost/api/admin/staff')));
    // The server log names the variable, never a value.
    expect(log).toHaveBeenCalledWith(expect.stringContaining('BETTER_AUTH_SECRET'));
  });

  it('returns 503 AUTH_NOT_CONFIGURED for auth paths while the secret is missing', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expectAuthNotConfigured(await GET(new Request('http://localhost/api/auth/get-session')));
    await expectAuthNotConfigured(
      await POST(
        new Request('http://localhost/api/auth/sign-in/email', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'a@example.com', password: 'x' }),
        }),
      ),
    );
  });

  it('treats a too-short secret as not configured', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', 'too-short');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expectAuthNotConfigured(await GET(new Request('http://localhost/api/admin/anything')));
    expect(log).toHaveBeenCalledWith(expect.stringContaining('shorter than 32'));
  });

  it('in production, a missing BETTER_AUTH_URL is also not configured', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BETTER_AUTH_URL', '');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expectAuthNotConfigured(await GET(new Request('http://localhost/api/admin/anything')));
    expect(log).toHaveBeenCalledWith(expect.stringContaining('BETTER_AUTH_URL'));
  });

  it('keeps the health check public', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    const response = await GET(new Request('http://localhost/api/health'));

    expect(response.status).not.toBe(503);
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

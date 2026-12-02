import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  consumeRateLimit: vi.fn(),
  deleteExpiredRateLimits: vi.fn(),
}));
vi.mock('@cirrus/db', () => db);

import { HttpError } from './http.js';
import { clientIp, fakeReference, isHoneypotTripped, rateLimit, rateLimitKey } from './rate-limit.js';

const SALT = 'test-salt';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

const requestFrom = (forwardedFor?: string) =>
  new Request('http://localhost/api/orders', {
    method: 'POST',
    headers: forwardedFor === undefined ? {} : { 'x-forwarded-for': forwardedFor },
  });

async function failure(promise: Promise<unknown>): Promise<HttpError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError);
    return error as HttpError;
  }
  throw new Error('expected a rejection');
}

/** A consume mock that counts up per key like the real table, with a fixed window length. */
function countingTable(retryAfterSeconds = 600) {
  const counts = new Map<string, number>();
  db.consumeRateLimit.mockImplementation(async ({ key }: { key: string }) => {
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return { count, retryAfterSeconds };
  });
  return counts;
}

beforeEach(() => {
  vi.stubEnv('RATE_LIMIT_SALT', SALT);
  db.consumeRateLimit.mockReset();
  db.deleteExpiredRateLimits.mockReset();
  db.consumeRateLimit.mockResolvedValue({ count: 1, retryAfterSeconds: 600 });
  db.deleteExpiredRateLimits.mockResolvedValue(0);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('clientIp', () => {
  it('uses the first x-forwarded-for entry, trimmed', () => {
    expect(clientIp(requestFrom('203.0.113.7'))).toBe('203.0.113.7');
    expect(clientIp(requestFrom('  203.0.113.7 , 10.0.0.1, 10.0.0.2'))).toBe('203.0.113.7');
  });

  it('falls back to one shared "unknown" client', () => {
    expect(clientIp(requestFrom())).toBe('unknown');
    expect(clientIp(requestFrom(''))).toBe('unknown');
    expect(clientIp(requestFrom(' , 10.0.0.1'))).toBe('unknown');
  });
});

describe('rateLimitKey', () => {
  it('is the sha256 hex of bucket + ip + salt', () => {
    const key = rateLimitKey('orders', '203.0.113.7');
    expect(key).toBe(sha(`orders203.0.113.7${SALT}`));
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain('203.0.113.7');
  });

  it('differs by bucket, by address and by salt', () => {
    const base = rateLimitKey('orders', '203.0.113.7');
    expect(rateLimitKey('bookings', '203.0.113.7')).not.toBe(base);
    expect(rateLimitKey('orders', '203.0.113.8')).not.toBe(base);
    vi.stubEnv('RATE_LIMIT_SALT', 'another-salt');
    expect(rateLimitKey('orders', '203.0.113.7')).not.toBe(base);
  });
});

describe('rateLimit', () => {
  const limiter = () => rateLimit({ bucket: 'orders', limit: 5, windowSeconds: 600, random: () => 0.5 });

  it('passes the hashed key and the window to the database, never the raw address', async () => {
    await limiter()({ request: requestFrom('203.0.113.7, 10.0.0.1') });

    expect(db.consumeRateLimit).toHaveBeenCalledTimes(1);
    expect(db.consumeRateLimit).toHaveBeenCalledWith({ key: sha(`orders203.0.113.7${SALT}`), windowSeconds: 600 });
    expect(JSON.stringify(db.consumeRateLimit.mock.calls)).not.toContain('203.0.113.7,');
    expect(JSON.stringify(db.consumeRateLimit.mock.calls)).not.toContain('10.0.0.1');
  });

  it('allows exactly `limit` requests and refuses the next with 429', async () => {
    countingTable();
    const limit = limiter();
    const request = () => requestFrom('203.0.113.7');

    for (let i = 0; i < 5; i++) await expect(limit({ request: request() })).resolves.toBeUndefined();

    const error = await failure(limit({ request: request() }));
    expect(error.status).toBe(429);
    expect(error.code).toBe('RATE_LIMITED');
  });

  it('answers with the agreed message and a Retry-After header', async () => {
    db.consumeRateLimit.mockResolvedValue({ count: 6, retryAfterSeconds: 421 });

    const error = await failure(limiter()({ request: requestFrom('203.0.113.7') }));

    expect(error.message).toBe('Too many requests. Please try again in a few minutes.');
    expect(new Headers(error.headers).get('retry-after')).toBe('421');
    expect(error.fields).toBeUndefined();
  });

  it('counts each client and each bucket on its own', async () => {
    countingTable();
    const orders = limiter();
    const bookings = rateLimit({ bucket: 'bookings', limit: 5, windowSeconds: 600, random: () => 0.5 });

    for (let i = 0; i < 5; i++) await orders({ request: requestFrom('203.0.113.7') });
    await expect(orders({ request: requestFrom('203.0.113.7') })).rejects.toBeInstanceOf(HttpError);

    await expect(orders({ request: requestFrom('203.0.113.8') })).resolves.toBeUndefined();
    await expect(bookings({ request: requestFrom('203.0.113.7') })).resolves.toBeUndefined();
  });

  it('puts every request without an address into one shared bucket', async () => {
    countingTable();
    const limit = limiter();
    for (let i = 0; i < 5; i++) await limit({ request: requestFrom() });
    await expect(limit({ request: requestFrom() })).rejects.toMatchObject({ status: 429 });
    expect(db.consumeRateLimit.mock.calls[0][0].key).toBe(sha(`ordersunknown${SALT}`));
  });

  it('lets the request through when the database fails, and logs no address', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    db.consumeRateLimit.mockRejectedValue(new Error('connection refused for 203.0.113.7'));

    await expect(limiter()({ request: requestFrom('203.0.113.7') })).resolves.toBeUndefined();

    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain('203.0.113.7');
  });

  describe('cleanup of expired rows', () => {
    it('runs on about 1% of calls', async () => {
      const limit = rateLimit({ bucket: 'orders', limit: 5, windowSeconds: 600, random: () => 0.005 });
      await limit({ request: requestFrom('203.0.113.7') });
      expect(db.deleteExpiredRateLimits).toHaveBeenCalledTimes(1);
    });

    it('is skipped on the other calls', async () => {
      const limit = rateLimit({ bucket: 'orders', limit: 5, windowSeconds: 600, random: () => 0.01 });
      await limit({ request: requestFrom('203.0.113.7') });
      expect(db.deleteExpiredRateLimits).not.toHaveBeenCalled();
    });

    it('does not fail the request when the cleanup fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      db.deleteExpiredRateLimits.mockRejectedValue(new Error('boom'));
      const limit = rateLimit({ bucket: 'orders', limit: 5, windowSeconds: 600, random: () => 0 });
      await expect(limit({ request: requestFrom('203.0.113.7') })).resolves.toBeUndefined();
    });

    it('still runs when the request is over the limit', async () => {
      db.consumeRateLimit.mockResolvedValue({ count: 9, retryAfterSeconds: 10 });
      const limit = rateLimit({ bucket: 'orders', limit: 5, windowSeconds: 600, random: () => 0 });
      await expect(limit({ request: requestFrom('203.0.113.7') })).rejects.toMatchObject({ status: 429 });
      expect(db.deleteExpiredRateLimits).toHaveBeenCalledTimes(1);
    });
  });

  it('still limits, with an empty salt and one warning, when RATE_LIMIT_SALT is missing', async () => {
    vi.unstubAllEnvs();
    vi.stubEnv('RATE_LIMIT_SALT', '');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    countingTable();
    const limit = limiter();

    for (let i = 0; i < 5; i++) await limit({ request: requestFrom('203.0.113.7') });
    await expect(limit({ request: requestFrom('203.0.113.7') })).rejects.toMatchObject({ status: 429 });

    expect(db.consumeRateLimit.mock.calls[0][0].key).toBe(sha('orders203.0.113.7'));
    // The warning is printed at most once per process and never contains an address or a salt value.
    expect(warn.mock.calls.length).toBeLessThanOrEqual(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('203.0.113.7');
  });
});

describe('isHoneypotTripped', () => {
  it('is true only for a non-blank string', () => {
    expect(isHoneypotTripped('https://spam.example')).toBe(true);
    expect(isHoneypotTripped(' x ')).toBe(true);
    expect(isHoneypotTripped('')).toBe(false);
    expect(isHoneypotTripped('   ')).toBe(false);
    expect(isHoneypotTripped(undefined)).toBe(false);
    expect(isHoneypotTripped(null)).toBe(false);
    expect(isHoneypotTripped(42)).toBe(false);
  });
});

describe('fakeReference', () => {
  it('looks like a real code and avoids 0, O, 1 and I', () => {
    for (let i = 0; i < 200; i++) {
      expect(fakeReference('CT')).toMatch(/^CT-[A-HJ-NP-Z2-9]{8}$/);
      expect(fakeReference('BK')).toMatch(/^BK-[A-HJ-NP-Z2-9]{8}$/);
    }
  });

  it('is different on each call', () => {
    expect(new Set(Array.from({ length: 20 }, () => fakeReference('CT'))).size).toBe(20);
  });
});

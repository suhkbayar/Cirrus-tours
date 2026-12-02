import { randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { getDb } from './client.js';
import { consumeRateLimit, deleteExpiredRateLimits } from './rate-limits.js';
import { rateLimits } from './schema/rate-limits.js';
import { describeDb } from './test/db.js';

describe('consumeRateLimit input', () => {
  it('rejects a window that is not a positive number', async () => {
    await expect(consumeRateLimit({ key: 'x', windowSeconds: 0 })).rejects.toThrow('windowSeconds');
    await expect(consumeRateLimit({ key: 'x', windowSeconds: -5 })).rejects.toThrow('windowSeconds');
    await expect(consumeRateLimit({ key: 'x', windowSeconds: Number.NaN })).rejects.toThrow('windowSeconds');
  });
});

describeDb('rate limits', () => {
  const created: string[] = [];

  /** A key no other row has; recorded so afterEach deletes exactly it. */
  function newKey(): string {
    const key = `test-${randomUUID()}`;
    created.push(key);
    return key;
  }

  async function rowFor(key: string) {
    const [row] = await getDb().select().from(rateLimits).where(eq(rateLimits.key, key));
    return row;
  }

  /** Writes a row directly. `expiresInSeconds` may be negative for a window that already ended. */
  async function seed(key: string, count: number, expiresInSeconds: number) {
    await getDb()
      .insert(rateLimits)
      .values({ key, count, expiresAt: sql`now() + make_interval(secs => ${expiresInSeconds}::double precision)` });
  }

  afterEach(async () => {
    const keys = created.splice(0);
    if (keys.length > 0) await getDb().delete(rateLimits).where(inArray(rateLimits.key, keys));
  });

  it('counts 1, 2, 3 inside one window and keeps the expiry', async () => {
    const key = newKey();
    const first = await consumeRateLimit({ key, windowSeconds: 600 });
    const firstRow = await rowFor(key);
    const second = await consumeRateLimit({ key, windowSeconds: 600 });
    const third = await consumeRateLimit({ key, windowSeconds: 600 });
    const thirdRow = await rowFor(key);

    expect([first.count, second.count, third.count]).toEqual([1, 2, 3]);
    expect(thirdRow?.count).toBe(3);
    expect(thirdRow?.expiresAt.getTime()).toBe(firstRow?.expiresAt.getTime());
  });

  it('keeps separate keys apart', async () => {
    const a = newKey();
    const b = newKey();
    await consumeRateLimit({ key: a, windowSeconds: 600 });
    await consumeRateLimit({ key: a, windowSeconds: 600 });
    const firstB = await consumeRateLimit({ key: b, windowSeconds: 600 });
    const thirdA = await consumeRateLimit({ key: a, windowSeconds: 600 });

    expect(firstB.count).toBe(1);
    expect(thirdA.count).toBe(3);
  });

  it('reports retryAfterSeconds between 1 and the window', async () => {
    const key = newKey();
    const first = await consumeRateLimit({ key, windowSeconds: 600 });
    const second = await consumeRateLimit({ key, windowSeconds: 600 });

    for (const usage of [first, second]) {
      expect(usage.retryAfterSeconds).toBeGreaterThanOrEqual(1);
      expect(usage.retryAfterSeconds).toBeLessThanOrEqual(600);
    }
    // A fresh 600 s window has barely started, so the answer is close to the whole window.
    expect(first.retryAfterSeconds).toBeGreaterThan(590);
  });

  it('never reports less than 1 second', async () => {
    const key = newKey();
    const usage = await consumeRateLimit({ key, windowSeconds: 0.01 });
    expect(usage.retryAfterSeconds).toBe(1);
  });

  it('starts a new window with count 1 when the old one has ended', async () => {
    const key = newKey();
    await seed(key, 9, -60);

    const usage = await consumeRateLimit({ key, windowSeconds: 600 });
    const row = await rowFor(key);

    expect(usage.count).toBe(1);
    expect(row?.count).toBe(1);
    // The new expiry is about 600 s from now, not the old one in the past.
    const secondsLeft = ((row?.expiresAt.getTime() ?? 0) - Date.now()) / 1000;
    expect(secondsLeft).toBeGreaterThan(500);
    expect(secondsLeft).toBeLessThanOrEqual(605);
  });

  it('keeps counting a window that has not ended, whatever the caller window says', async () => {
    const key = newKey();
    await seed(key, 4, 300);

    const usage = await consumeRateLimit({ key, windowSeconds: 3600 });
    const row = await rowFor(key);

    expect(usage.count).toBe(5);
    expect(usage.retryAfterSeconds).toBeLessThanOrEqual(300);
    const secondsLeft = ((row?.expiresAt.getTime() ?? 0) - Date.now()) / 1000;
    expect(secondsLeft).toBeLessThanOrEqual(305);
  });

  it('counts every request when many arrive at once', async () => {
    const key = newKey();
    const results = await Promise.all(
      Array.from({ length: 8 }, () => consumeRateLimit({ key, windowSeconds: 600 })),
    );
    expect(results.map((r) => r.count).sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('deleteExpiredRateLimits removes expired rows and keeps live ones', async () => {
    const expired = newKey();
    const live = newKey();
    await seed(expired, 3, -10);
    await seed(live, 3, 600);

    const removed = await deleteExpiredRateLimits();

    expect(removed).toBeGreaterThanOrEqual(1);
    expect(await rowFor(expired)).toBeUndefined();
    expect((await rowFor(live))?.count).toBe(3);
  });
});

import { lte, sql } from 'drizzle-orm';
import { getDb } from './client.js';
import { rateLimits } from './schema/rate-limits.js';

export type RateLimitUsage = {
  /** How many requests this key has made in the current window, including this one. */
  count: number;
  /** Whole seconds until the window ends. At least 1. */
  retryAfterSeconds: number;
};

/**
 * Counts one request against `key` in one atomic statement and returns the new count.
 *
 * A new key starts a window of `windowSeconds` with count 1. An existing key whose window has ended starts a
 * fresh window (count 1, new expiry); otherwise its count goes up by one and the expiry stays. Every time
 * comparison uses the database clock, so function instances cannot disagree about when a window ends.
 */
export async function consumeRateLimit(input: { key: string; windowSeconds: number }): Promise<RateLimitUsage> {
  const { key, windowSeconds } = input;
  if (!Number.isFinite(windowSeconds) || windowSeconds <= 0) throw new Error('windowSeconds must be positive.');

  const windowEnd = sql`now() + make_interval(secs => ${windowSeconds}::double precision)`;

  const [row] = await getDb()
    .insert(rateLimits)
    .values({ key, count: 1, expiresAt: windowEnd })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.expiresAt} <= now() then 1 else ${rateLimits.count} + 1 end`,
        expiresAt: sql`case when ${rateLimits.expiresAt} <= now() then ${windowEnd} else ${rateLimits.expiresAt} end`,
      },
    })
    .returning({
      count: rateLimits.count,
      retryAfterSeconds: sql<number>`greatest(1, ceil(extract(epoch from ${rateLimits.expiresAt} - now())))::int`,
    });

  if (!row) throw new Error('Rate limit upsert returned no row.');
  return { count: Number(row.count), retryAfterSeconds: Number(row.retryAfterSeconds) };
}

/** Deletes rows whose window has ended. Returns how many were removed. */
export async function deleteExpiredRateLimits(): Promise<number> {
  const deleted = await getDb()
    .delete(rateLimits)
    .where(lte(rateLimits.expiresAt, sql`now()`))
    .returning({ key: rateLimits.key });
  return deleted.length;
}

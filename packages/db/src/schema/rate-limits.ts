import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Rate-limit counters for the public POST routes. One row per window: `key` is a sha256 hex digest of the
 * bucket, the client address and a salt (see packages/server/src/rate-limit.ts), so no raw address is stored.
 * Separate from Better Auth's `rate_limit` table (`authRateLimit`).
 */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('rate_limits_expires_at_idx').on(t.expiresAt)],
);

export type RateLimitRow = typeof rateLimits.$inferSelect;

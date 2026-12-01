import { randomUUID } from 'node:crypto';
import { authRateLimit, authUser, getDb } from '@cirrus/db';
import { inArray, like } from 'drizzle-orm';
import { describe } from 'vitest';

// Point getDb() at the test database when one is configured. This runs before the first query,
// because getDb() reads DATABASE_URL on first use. Without DATABASE_URL_TEST the tests use DATABASE_URL.
if (process.env.DATABASE_URL_TEST) process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

const hasDb = Boolean(process.env.DATABASE_URL);

if (!hasDb) console.info('No DATABASE_URL or DATABASE_URL_TEST set: skipping database tests.');

/** `describe` when a database URL is set, otherwise `describe.skip`. */
export const describeDb = hasDb ? describe : describe.skip;

/** An email no other row has, so a test can delete exactly what it created. */
export function uniqueEmail(): string {
  return `e2e+${randomUUID()}@example.com`;
}

/** A client address no other test uses, so rate-limit buckets never collide. */
export function uniqueIp(): string {
  const bytes = randomUUID().replace(/-/g, '');
  return `10.${parseInt(bytes.slice(0, 2), 16)}.${parseInt(bytes.slice(2, 4), 16)}.${parseInt(bytes.slice(4, 6), 16)}`;
}

/**
 * Deletes the rate-limit rows a test created for its own client address.
 * Better Auth stores keys as `<ip>|<path>`, so matching up to the `|` separator keeps `10.1.2.3`
 * from also matching `10.1.2.30`.
 */
export async function deleteRateLimitFor(ip: string): Promise<void> {
  await getDb().delete(authRateLimit).where(like(authRateLimit.key, `${ip}|%`));
}

/** Deletes exactly these users; their sessions and accounts go with them (cascade). */
export async function deleteUsersByEmail(emails: string[]): Promise<void> {
  if (emails.length === 0) return;
  await getDb().delete(authUser).where(inArray(authUser.email, emails));
}

import { randomUUID } from 'node:crypto';
import { describe } from 'vitest';
import { resetDbCacheForTests } from '../client.js';

// Point getDb() at the test database when one is configured, before any query runs.
// Without DATABASE_URL_TEST the tests use DATABASE_URL.
if (process.env.DATABASE_URL_TEST) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
  resetDbCacheForTests();
}

const hasDb = Boolean(process.env.DATABASE_URL);

if (!hasDb) console.info('No DATABASE_URL or DATABASE_URL_TEST set: skipping database tests.');

/** `describe` when a database URL is set, otherwise `describe.skip`. */
export const describeDb = hasDb ? describe : describe.skip;

/** A contact email no other row has, so a test can delete exactly what it created. */
export function uniqueEmail(): string {
  return `e2e+${randomUUID()}@example.com`;
}

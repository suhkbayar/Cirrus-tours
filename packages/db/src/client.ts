import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema/index.js';

export type Database = NeonHttpDatabase<typeof schema>;

let cached: Database | undefined;

/**
 * Drizzle over Neon's HTTP driver: each query is one HTTPS request, so serverless functions
 * hold no open connections between invocations. Created on first use so that importing this
 * package never throws when DATABASE_URL is missing (for example during a frontend build).
 */
export function getDb(): Database {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set.');
  cached = drizzle({ client: neon(url), schema });
  return cached;
}

/** Test helper: forgets the cached client so the next getDb() re-reads DATABASE_URL. */
export function resetDbCacheForTests(): void {
  cached = undefined;
}

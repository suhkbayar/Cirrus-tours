import { sql } from 'drizzle-orm';
import { getDb } from './client.js';

/** Runs `select 1` against the database. Resolves when it is reachable; any failure propagates. */
export async function pingDb(): Promise<void> {
  await getDb().execute(sql`select 1`);
}

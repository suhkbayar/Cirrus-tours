import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/** Where the two dev servers listen. Override to point at servers started elsewhere. */
export const WEB_URL = (process.env.E2E_WEB_URL ?? 'http://localhost:5173').replace(/\/+$/, '');
export const ADMIN_URL = (process.env.E2E_ADMIN_URL ?? 'http://localhost:5174').replace(/\/+$/, '');

/** Where the admin sign-in is saved by auth.setup.ts and reused by the admin specs. */
export const ADMIN_STATE = fileURLToPath(new URL('./.auth/admin.json', import.meta.url));

/**
 * One fake client address per run (RFC 5737 TEST-NET-3). The public POST routes rate-limit on the first
 * `x-forwarded-for` entry, so a fresh address each run keeps the 3 reviews per hour limit from blocking
 * the second run. Set once, when the config loads in the main process; Playwright's workers inherit it.
 */
process.env.E2E_FORWARDED_FOR ??= `203.0.113.${randomInt(1, 255)}`;
export const FORWARDED_FOR: string = process.env.E2E_FORWARDED_FOR;

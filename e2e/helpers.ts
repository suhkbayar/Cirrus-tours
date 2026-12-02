import { randomBytes } from 'node:crypto';
import { test as base, expect, type APIRequestContext } from '@playwright/test';
import { ADMIN_STATE, ADMIN_URL, FORWARDED_FOR, WEB_URL } from './env';

export { ADMIN_STATE, ADMIN_URL, FORWARDED_FOR, WEB_URL };

/** Matches the 8 character reference suffix of CT-… and BK-… (no 0, 1, I, O). */
const REFERENCE_CHARS = '[A-HJ-NP-Z2-9]{8}';
export const ORDER_REFERENCE = new RegExp(`CT-${REFERENCE_CHARS}`);
export const BOOKING_REFERENCE = new RegExp(`BK-${REFERENCE_CHARS}`);

function stamp(): string {
  return `${Date.now()}-${randomBytes(3).toString('hex')}`;
}

/** Every contact email used by the suite. The cleanup script deletes rows by this exact shape. */
export function e2eEmail(): string {
  return `e2e+${stamp()}@example.com`;
}

/** Reviewer names start with "E2E " so the cleanup script can find them. */
export function e2eName(label: string): string {
  return `E2E ${label} ${stamp()}`;
}

/** YYYY-MM-DD for today plus `days`, in local time (the checkout date input uses local dates). */
export function localDateIn(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString('en-CA');
}

/** The `test` to use for web specs: every call the browser makes to the web API carries the per-run client address. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(
      (url) => url.origin === new URL(WEB_URL).origin && url.pathname.startsWith('/api/'),
      (route) => route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': FORWARDED_FOR } }),
    );
    await use(context);
  },
});

export { expect };

/** The slug of the first published tour. `id` in the catalog DTO is the slug. */
export async function firstTourSlug(request: APIRequestContext): Promise<string> {
  const response = await request.get(`${WEB_URL}/api/catalog`);
  expect(response.ok(), 'GET /api/catalog should succeed').toBe(true);
  const body = (await response.json()) as { tours: Array<{ id: string }> };
  const slug = body.tours[0]?.id;
  expect(slug, 'the catalog needs at least one published tour').toBeTruthy();
  return slug!;
}

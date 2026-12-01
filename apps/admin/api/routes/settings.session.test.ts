import { getDb, siteSettings } from '@cirrus/db';
import { eq } from 'drizzle-orm';
import { afterEach, expect, it } from 'vitest';
import { PUT } from '../index.js';
import { createUser } from '../lib/users.js';
import { deleteUsersByEmail, describeDb, uniqueEmail } from '../test/db.js';
import { call, cleanupRateLimits, errorCode, signIn } from '../test/helpers.js';

// No database is mocked here (settings.test.ts stubs it), and nothing here writes a real setting:
// the only write attempted is by a staff user and must be refused.
const origin = 'http://localhost:5174';
const emails: string[] = [];

async function staffSession() {
  const email = uniqueEmail();
  emails.push(email);
  const { user, temporaryPassword } = await createUser({ name: 'Settings Staff', email, role: 'staff' });
  return { id: user.id, cookie: await signIn(email, temporaryPassword) };
}

const put = (body: unknown, cookie?: string) =>
  PUT(
    new Request(`${origin}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );

describeDb('admin settings routes (real session)', () => {
  afterEach(async () => {
    await deleteUsersByEmail(emails.splice(0));
    await cleanupRateLimits();
  });

  it('gives a signed-in staff user 403 on PUT and records no write by that user', async () => {
    const staff = await staffSession();

    const response = await put({ whatsappNumber: '97699112233' }, staff.cookie);

    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe('FORBIDDEN');
    const written = await getDb().select().from(siteSettings).where(eq(siteSettings.updatedBy, staff.id));
    expect(written).toEqual([]);
  });

  it('lets that staff user read all seven keys', async () => {
    const staff = await staffSession();

    const response = await call('GET', '/api/admin/settings', { cookie: staff.cookie });
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(Object.keys(body).sort()).toEqual([
      'adminUrl',
      'bankTransferDetails',
      'inquiryEmail',
      'messengerPage',
      'notifyEmails',
      'siteUrl',
      'whatsappNumber',
    ]);
  });

  it('answers PUT without a session with 401', async () => {
    const response = await put({ whatsappNumber: '97699112233' });
    expect(response.status).toBe(401);
  });
});

import { authUser, getDb } from '@cirrus/db';
import { eq } from 'drizzle-orm';
import { afterEach, expect, it } from 'vitest';
import { createUser } from '../lib/users.js';
import { deleteUsersByEmail, describeDb, uniqueEmail, uniqueIp } from '../test/db.js';
import { call, cleanupRateLimits, signIn } from '../test/helpers.js';

const emails: string[] = [];

describeDb('/api/auth (database)', () => {
  afterEach(async () => {
    await deleteUsersByEmail(emails.splice(0));
    await cleanupRateLimits();
  });

  it('rejects sign-up and creates no user', async () => {
    const email = uniqueEmail();
    emails.push(email); // cleanup in case the rule ever breaks

    const response = await call('POST', '/api/auth/sign-up/email', {
      body: { email, password: 'a-long-enough-password', name: 'Intruder' },
    });

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    const rows = await getDb().select({ id: authUser.id }).from(authUser).where(eq(authUser.email, email));
    expect(rows).toHaveLength(0);
  });

  it('rate limits repeated bad passwords from one address with 429', async () => {
    const email = uniqueEmail();
    emails.push(email);
    await createUser({ name: 'Rate Limited', email, role: 'staff' });
    const ip = uniqueIp();

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 8; attempt++) {
      const response = await call('POST', '/api/auth/sign-in/email', {
        body: { email, password: `wrong-password-${attempt}` },
        ip,
      });
      statuses.push(response.status);
    }

    expect(statuses[0]).toBe(401);
    expect(statuses).toContain(429);
    // Once limited, it stays limited within the window.
    expect(statuses.at(-1)).toBe(429);
  });

  it('rate limits per address: another address is not affected', async () => {
    const email = uniqueEmail();
    emails.push(email);
    const { temporaryPassword } = await createUser({ name: 'Other IP', email, role: 'staff' });
    const blockedIp = uniqueIp();
    for (let attempt = 0; attempt < 8; attempt++) {
      await call('POST', '/api/auth/sign-in/email', { body: { email, password: 'nope-nope-nope' }, ip: blockedIp });
    }

    await expect(signIn(email, temporaryPassword, uniqueIp())).resolves.toContain('session_token');
  });

  it('cannot be used to give yourself the owner role', async () => {
    const email = uniqueEmail();
    emails.push(email);
    const { user, temporaryPassword } = await createUser({ name: 'Climber', email, role: 'staff' });
    const cookie = await signIn(email, temporaryPassword);

    await call('POST', '/api/auth/update-user', { cookie, body: { role: 'owner', disabled: false, name: 'Climber' } });

    const [row] = await getDb().select({ role: authUser.role }).from(authUser).where(eq(authUser.id, user.id));
    expect(row.role).toBe('staff');
  });
});

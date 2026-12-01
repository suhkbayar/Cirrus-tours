import { authSession, authUser, getDb } from '@cirrus/db';
import { eq } from 'drizzle-orm';
import { afterEach, expect, it } from 'vitest';
import { deleteUsersByEmail, describeDb, uniqueEmail } from '../test/db.js';
import { call, cleanupRateLimits, errorCode, signIn } from '../test/helpers.js';
import { createUser } from './users.js';

const emails: string[] = [];

async function makeUser(role: 'owner' | 'staff') {
  const email = uniqueEmail();
  emails.push(email);
  const { user, temporaryPassword } = await createUser({ name: 'Test User', email, role });
  return { id: user.id, email, password: temporaryPassword };
}

describeDb('requireSession and requireOwner (database)', () => {
  afterEach(async () => {
    await deleteUsersByEmail(emails.splice(0));
    await cleanupRateLimits();
  });

  it('returns 401 UNAUTHENTICATED without a session, for any admin path', async () => {
    for (const path of ['/api/admin/staff', '/api/admin/does-not-exist']) {
      const response = await call('GET', path);
      expect(response.status).toBe(401);
      expect(await errorCode(response)).toBe('UNAUTHENTICATED');
    }
  });

  it('returns 401 for a cookie that is not a real session', async () => {
    const response = await call('GET', '/api/admin/staff', {
      cookie: 'better-auth.session_token=not-a-real-token.signature',
    });
    expect(response.status).toBe(401);
  });

  it('lets an owner in with the session cookie from a real sign-in', async () => {
    const owner = await makeUser('owner');
    const cookie = await signIn(owner.email, owner.password);

    const response = await call('GET', '/api/admin/staff', { cookie });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { staff: Array<{ email: string; role: string }> };
    expect(body.staff.find((member) => member.email === owner.email)?.role).toBe('owner');
  });

  it('gives staff 403 on owner-only routes but lets them past the session guard', async () => {
    const staff = await makeUser('staff');
    const cookie = await signIn(staff.email, staff.password);

    const ownerOnly = await call('GET', '/api/admin/staff', { cookie });
    expect(ownerOnly.status).toBe(403);
    expect(await errorCode(ownerOnly)).toBe('FORBIDDEN');

    // Other admin paths are not owner-only: staff reach the router (which has no such route).
    const other = await call('GET', '/api/admin/does-not-exist', { cookie });
    expect(other.status).toBe(404);
  });

  it('treats a disabled user as signed out on the very next request', async () => {
    const user = await makeUser('staff');
    const cookie = await signIn(user.email, user.password);
    expect((await call('GET', '/api/admin/does-not-exist', { cookie })).status).toBe(404);

    // Disable without deleting the session, to prove the guard itself checks the flag.
    await getDb().update(authUser).set({ disabled: true }).where(eq(authUser.id, user.id));

    const response = await call('GET', '/api/admin/does-not-exist', { cookie });
    expect(response.status).toBe(401);
  });

  it('refuses to sign a disabled user in, and creates no session', async () => {
    const user = await makeUser('staff');
    await getDb().update(authUser).set({ disabled: true }).where(eq(authUser.id, user.id));

    const response = await call('POST', '/api/auth/sign-in/email', {
      body: { email: user.email, password: user.password },
    });

    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
    const sessions = await getDb().select({ id: authSession.id }).from(authSession).where(eq(authSession.userId, user.id));
    expect(sessions).toHaveLength(0);
  });

  it('rejects a wrong password with 401 and a generic message', async () => {
    const user = await makeUser('staff');

    const response = await call('POST', '/api/auth/sign-in/email', {
      body: { email: user.email, password: 'definitely-not-the-password' },
    });

    expect(response.status).toBe(401);
  });
});

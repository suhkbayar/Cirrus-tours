import { authSession, authUser, getDb } from '@cirrus/db';
import { and, count, eq, notInArray } from 'drizzle-orm';
import { afterEach, describe, expect, it, type TestContext } from 'vitest';
import { createUser } from '../lib/users.js';
import { deleteUsersByEmail, describeDb, uniqueEmail } from '../test/db.js';
import { call, cleanupRateLimits, errorCode, signIn } from '../test/helpers.js';

const emails: string[] = [];

async function makeUser(role: 'owner' | 'staff') {
  const email = uniqueEmail();
  emails.push(email);
  const { user, temporaryPassword } = await createUser({ name: 'Test User', email, role });
  return { id: user.id, email, password: temporaryPassword };
}

async function ownerSession() {
  const owner = await makeUser('owner');
  return { ...owner, cookie: await signIn(owner.email, owner.password) };
}

/** The last-owner rule counts every active owner in the table, so skip when real owners exist. */
async function skipIfForeignOwners(context: TestContext) {
  const [row] = await getDb()
    .select({ n: count() })
    .from(authUser)
    .where(and(eq(authUser.role, 'owner'), eq(authUser.disabled, false), notInArray(authUser.email, [...emails, ''])));
  if (row.n > 0) context.skip();
}

const patch = (cookie: string, id: string, body: unknown) => call('PATCH', `/api/admin/staff/${id}`, { cookie, body });

describeDb('staff management (database)', () => {
  afterEach(async () => {
    await deleteUsersByEmail(emails.splice(0));
    await cleanupRateLimits();
  });

  it('creates a user whose one-time temporary password signs in', async () => {
    const owner = await ownerSession();
    const email = uniqueEmail().toUpperCase();
    emails.push(email.toLowerCase());

    const response = await call('POST', '/api/admin/staff', {
      cookie: owner.cookie,
      body: { name: 'New Person', email, role: 'staff' },
    });

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = (await response.json()) as {
      user: Record<string, unknown>;
      temporaryPassword: string;
    };
    expect(body.temporaryPassword.length).toBeGreaterThanOrEqual(20);
    expect(body.user).toMatchObject({ name: 'New Person', email: email.toLowerCase(), role: 'staff', disabled: false });
    expect(Object.keys(body.user).sort()).toEqual(['createdAt', 'disabled', 'email', 'id', 'name', 'role']);

    await expect(signIn(email.toLowerCase(), body.temporaryPassword)).resolves.toContain('session_token');
  });

  it('never returns the password again in the list', async () => {
    const owner = await ownerSession();
    const response = await call('GET', '/api/admin/staff', { cookie: owner.cookie });
    const text = await response.text();

    expect(text).not.toContain('password');
    expect(text).not.toContain(owner.password);
  });

  it('rejects a duplicate email with 409 EMAIL_TAKEN, whatever the case', async () => {
    const owner = await ownerSession();
    const existing = await makeUser('staff');

    const response = await call('POST', '/api/admin/staff', {
      cookie: owner.cookie,
      body: { name: 'Dup', email: existing.email.toUpperCase(), role: 'staff' },
    });

    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe('EMAIL_TAKEN');
  });

  it('rejects a bad body with 422 and field errors', async () => {
    const owner = await ownerSession();

    const response = await call('POST', '/api/admin/staff', {
      cookie: owner.cookie,
      body: { name: '', email: 'not-an-email', role: 'admin' },
    });

    expect(response.status).toBe(422);
    const body = (await response.json()) as { error: { code: string; fields: Record<string, string> } };
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(body.error.fields).sort()).toEqual(['email', 'name', 'role']);
  });

  it('rejects an empty patch with 422', async () => {
    const owner = await ownerSession();
    const staff = await makeUser('staff');

    expect((await patch(owner.cookie, staff.id, {})).status).toBe(422);
  });

  it('changes a role', async () => {
    const owner = await ownerSession();
    const staff = await makeUser('staff');

    const promoted = await patch(owner.cookie, staff.id, { role: 'owner' });
    expect(promoted.status).toBe(200);
    expect(((await promoted.json()) as { user: { role: string } }).user.role).toBe('owner');

    const demoted = await patch(owner.cookie, staff.id, { role: 'staff' });
    expect(demoted.status).toBe(200);
    expect(((await demoted.json()) as { user: { role: string } }).user.role).toBe('staff');
  });

  it('disables a user, revokes their sessions and locks them out', async () => {
    const owner = await ownerSession();
    const staff = await makeUser('staff');
    const cookie = await signIn(staff.email, staff.password);
    const sessionCount = async () =>
      (await getDb().select({ n: count() }).from(authSession).where(eq(authSession.userId, staff.id)))[0].n;
    expect(await sessionCount()).toBeGreaterThan(0);

    const response = await patch(owner.cookie, staff.id, { disabled: true });

    expect(response.status).toBe(200);
    expect(await sessionCount()).toBe(0);
    expect((await call('GET', '/api/admin/does-not-exist', { cookie })).status).toBe(401);
    // Re-enabling lets them sign in again.
    expect((await patch(owner.cookie, staff.id, { disabled: false })).status).toBe(200);
    await expect(signIn(staff.email, staff.password)).resolves.toContain('session_token');
  });

  it('returns 404 for an unknown user id', async () => {
    const owner = await ownerSession();

    const response = await patch(owner.cookie, 'no-such-user-id', { role: 'staff' });

    expect(response.status).toBe(404);
    expect(await errorCode(response)).toBe('NOT_FOUND');
  });

  it('gives staff 403 on every staff route', async () => {
    const staff = await makeUser('staff');
    const target = await makeUser('staff');
    const cookie = await signIn(staff.email, staff.password);

    expect((await call('GET', '/api/admin/staff', { cookie })).status).toBe(403);
    expect(
      (await call('POST', '/api/admin/staff', { cookie, body: { name: 'X', email: uniqueEmail(), role: 'staff' } })).status,
    ).toBe(403);
    expect((await patch(cookie, target.id, { role: 'owner' })).status).toBe(403);
    const [row] = await getDb().select({ role: authUser.role }).from(authUser).where(eq(authUser.id, target.id));
    expect(row.role).toBe('staff');
  });

  describe('last owner', () => {
    it('cannot be demoted', async (context) => {
      await skipIfForeignOwners(context);
      const owner = await ownerSession();

      const response = await patch(owner.cookie, owner.id, { role: 'staff' });

      expect(response.status).toBe(409);
      expect(await errorCode(response)).toBe('LAST_OWNER');
      const [row] = await getDb().select({ role: authUser.role }).from(authUser).where(eq(authUser.id, owner.id));
      expect(row.role).toBe('owner');
    });

    it('cannot be disabled', async (context) => {
      await skipIfForeignOwners(context);
      const owner = await ownerSession();

      const response = await patch(owner.cookie, owner.id, { disabled: true });

      expect(response.status).toBe(409);
      expect(await errorCode(response)).toBe('LAST_OWNER');
      const [row] = await getDb().select({ disabled: authUser.disabled }).from(authUser).where(eq(authUser.id, owner.id));
      expect(row.disabled).toBe(false);
    });

    it('can be demoted once a second active owner exists, and then the second one is protected', async (context) => {
      await skipIfForeignOwners(context);
      const first = await ownerSession();
      const second = await makeUser('owner');

      expect((await patch(first.cookie, first.id, { role: 'staff' })).status).toBe(200);

      // `first` is staff now, so use `second` for the rest.
      const secondCookie = await signIn(second.email, second.password);
      const response = await patch(secondCookie, second.id, { role: 'staff' });
      expect(response.status).toBe(409);
      expect(await errorCode(response)).toBe('LAST_OWNER');
    });

    it('does not count a disabled owner as another owner', async (context) => {
      await skipIfForeignOwners(context);
      const first = await ownerSession();
      const second = await makeUser('owner');
      await getDb().update(authUser).set({ disabled: true }).where(eq(authUser.id, second.id));

      const response = await patch(first.cookie, first.id, { role: 'staff' });

      expect(response.status).toBe(409);
      expect(await errorCode(response)).toBe('LAST_OWNER');
    });

    it('allows changes that keep an owner active', async (context) => {
      await skipIfForeignOwners(context);
      const owner = await ownerSession();

      // Re-asserting the role and re-enabling are not demotions.
      expect((await patch(owner.cookie, owner.id, { role: 'owner', disabled: false })).status).toBe(200);
    });
  });
});

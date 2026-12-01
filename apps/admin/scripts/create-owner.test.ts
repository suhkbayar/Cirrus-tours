import { authAccount, authUser, getDb } from '@cirrus/db';
import { eq } from 'drizzle-orm';
import { afterEach, expect, it } from 'vitest';
import { createUser } from '../server/lib/users.js';
import { deleteUsersByEmail, describeDb, uniqueEmail } from '../server/test/db.js';
import { call, cleanupRateLimits, signIn } from '../server/test/helpers.js';
import { createOwner } from './create-owner.js';

const emails: string[] = [];

const readUser = async (id: string) =>
  (await getDb().select({ role: authUser.role, disabled: authUser.disabled }).from(authUser).where(eq(authUser.id, id)))[0];

describeDb('create-owner (database)', () => {
  afterEach(async () => {
    await deleteUsersByEmail(emails.splice(0));
    await cleanupRateLimits();
  });

  it('creates an owner with a temporary password that signs in', async () => {
    const email = uniqueEmail();
    emails.push(email);

    const result = await createOwner({ email: email.toUpperCase(), name: 'First Owner' });

    expect(result.created).toBe(true);
    expect(result.temporaryPassword).toBeTruthy();
    expect(await readUser(result.userId)).toEqual({ role: 'owner', disabled: false });

    const cookie = await signIn(email, result.temporaryPassword!);
    expect((await call('GET', '/api/admin/staff', { cookie })).status).toBe(200);
  });

  it('promotes and re-enables an existing user and keeps their password', async () => {
    const email = uniqueEmail();
    emails.push(email);
    const { user, temporaryPassword } = await createUser({ name: 'Was Staff', email, role: 'staff' });
    await getDb().update(authUser).set({ disabled: true }).where(eq(authUser.id, user.id));

    const result = await createOwner({ email, name: 'Ignored Name' });

    expect(result).toEqual({ userId: user.id, created: false });
    expect(await readUser(user.id)).toEqual({ role: 'owner', disabled: false });
    // The old password still works: nothing was overwritten.
    await expect(signIn(email, temporaryPassword)).resolves.toContain('session_token');
  });

  it('issues a new password for an existing user only with resetPassword', async () => {
    const email = uniqueEmail();
    emails.push(email);
    const { user, temporaryPassword } = await createUser({ name: 'Locked Out', email, role: 'staff' });

    const result = await createOwner({ email, name: 'Locked Out', resetPassword: true });

    expect(result.created).toBe(false);
    expect(result.temporaryPassword).toBeTruthy();
    expect(result.temporaryPassword).not.toBe(temporaryPassword);
    await expect(signIn(email, result.temporaryPassword!)).resolves.toContain('session_token');
    await expect(signIn(email, temporaryPassword)).rejects.toThrow();
    expect(await readUser(user.id)).toEqual({ role: 'owner', disabled: false });
  });

  it('gives a password to a promoted user who has none', async () => {
    const email = uniqueEmail();
    emails.push(email);
    const { user } = await createUser({ name: 'No Password', email, role: 'staff' });
    await getDb().delete(authAccount).where(eq(authAccount.userId, user.id));

    const result = await createOwner({ email, name: 'No Password' });

    expect(result.created).toBe(false);
    await expect(signIn(email, result.temporaryPassword!)).resolves.toContain('session_token');
  });
});

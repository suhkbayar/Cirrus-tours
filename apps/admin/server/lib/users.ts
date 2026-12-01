import { randomBytes, randomUUID } from 'node:crypto';
import { authAccount, authSession, authUser, getDb } from '@cirrus/db';
import { HttpError } from '@cirrus/server';
import { hashPassword } from 'better-auth/crypto';
import { and, asc, eq, exists, ne, or, sql } from 'drizzle-orm';
import type { Role } from './session.js';

/** The columns safe to send to the browser. Never includes anything from the account table. */
const publicColumns = {
  id: authUser.id,
  name: authUser.name,
  email: authUser.email,
  role: authUser.role,
  disabled: authUser.disabled,
  createdAt: authUser.createdAt,
};

export type StaffMember = {
  id: string;
  name: string;
  email: string;
  role: Role;
  disabled: boolean;
  createdAt: Date;
};

const toStaffMember = (row: { role: string } & Omit<StaffMember, 'role'>): StaffMember => ({
  ...row,
  role: row.role === 'owner' ? 'owner' : 'staff',
});

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** A random password, shown once to whoever creates the account. About 144 bits. */
export function generateTemporaryPassword(): string {
  return randomBytes(18).toString('base64url');
}

function isUniqueViolation(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current && depth < 5; depth++) {
    if (typeof current === 'object' && (current as { code?: unknown }).code === '23505') return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export async function listStaff(): Promise<StaffMember[]> {
  const rows = await getDb().select(publicColumns).from(authUser).orderBy(asc(authUser.createdAt), asc(authUser.email));
  return rows.map(toStaffMember);
}

/**
 * Creates a user and its credential account in one atomic batch. Throws 409 EMAIL_TAKEN when the email
 * already exists. Returns the temporary password; it is not stored anywhere in plain text.
 */
export async function createUser(input: {
  name: string;
  email: string;
  role: Role;
}): Promise<{ user: StaffMember; temporaryPassword: string }> {
  const db = getDb();
  const id = randomUUID();
  const email = normalizeEmail(input.email);
  const temporaryPassword = generateTemporaryPassword();
  const password = await hashPassword(temporaryPassword);

  try {
    await db.batch([
      db.insert(authUser).values({ id, name: input.name.trim(), email, role: input.role, emailVerified: true }),
      db.insert(authAccount).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, 'EMAIL_TAKEN', 'A user with this email already exists.');
    throw error;
  }

  const [row] = await db.select(publicColumns).from(authUser).where(eq(authUser.id, id)).limit(1);
  return { user: toStaffMember(row), temporaryPassword };
}

/** Sets a new random password on the user's credential account (creating the account if missing). */
export async function resetCredentialPassword(userId: string): Promise<string> {
  const db = getDb();
  const temporaryPassword = generateTemporaryPassword();
  const password = await hashPassword(temporaryPassword);
  const [existing] = await db
    .select({ id: authAccount.id })
    .from(authAccount)
    .where(and(eq(authAccount.userId, userId), eq(authAccount.providerId, 'credential')))
    .limit(1);
  if (existing) {
    await db.update(authAccount).set({ password }).where(eq(authAccount.id, existing.id));
  } else {
    await db
      .insert(authAccount)
      .values({ id: randomUUID(), accountId: userId, providerId: 'credential', userId, password });
  }
  // Old sessions must not outlive a password reset.
  await db.delete(authSession).where(eq(authSession.userId, userId));
  return temporaryPassword;
}

export async function hasCredentialAccount(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: authAccount.id })
    .from(authAccount)
    .where(and(eq(authAccount.userId, userId), eq(authAccount.providerId, 'credential')))
    .limit(1);
  return Boolean(row);
}

/**
 * Changes a user's role and/or disabled flag.
 *
 * The last active owner can't be demoted or disabled: that rule lives in the WHERE of a single UPDATE
 * (the target is not an active owner, or another active owner exists), so there is no read-then-write
 * gap for one caller. Neon's HTTP driver has no interactive transactions, so two simultaneous demotions
 * of two different owners could in theory both pass; see AUTONOMOUS-DECISIONS.md.
 */
export async function updateStaff(
  id: string,
  patch: { role?: Role; disabled?: boolean },
): Promise<StaffMember> {
  const db = getDb();
  const set: { role?: Role; disabled?: boolean } = {};
  if (patch.role !== undefined) set.role = patch.role;
  if (patch.disabled !== undefined) set.disabled = patch.disabled;
  if (Object.keys(set).length === 0) throw new HttpError(422, 'VALIDATION_FAILED', 'Nothing to change.');

  const removesAnOwner = patch.role === 'staff' || patch.disabled === true;
  const anotherActiveOwner = exists(
    db
      .select({ one: sql`1` })
      .from(authUser)
      .where(and(eq(authUser.role, 'owner'), eq(authUser.disabled, false), ne(authUser.id, id))),
  );
  const guard = removesAnOwner
    ? or(ne(authUser.role, 'owner'), eq(authUser.disabled, true), anotherActiveOwner)
    : undefined;

  const [updated] = await db
    .update(authUser)
    .set(set)
    .where(and(eq(authUser.id, id), guard))
    .returning(publicColumns);

  if (!updated) {
    const [found] = await db.select({ id: authUser.id }).from(authUser).where(eq(authUser.id, id)).limit(1);
    if (!found) throw new HttpError(404, 'NOT_FOUND', 'No such user.');
    throw new HttpError(409, 'LAST_OWNER', 'There must be at least one active owner.');
  }

  // A disabled user must not keep any session alive.
  if (patch.disabled === true) await db.delete(authSession).where(eq(authSession.userId, id));
  return toStaffMember(updated);
}

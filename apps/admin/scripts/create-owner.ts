import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { authUser, getDb } from '@cirrus/db';
import { eq } from 'drizzle-orm';
import { createUser, hasCredentialAccount, normalizeEmail, resetCredentialPassword } from '../server/lib/users.js';

export type CreateOwnerResult = {
  userId: string;
  /** True when a new user was created, false when an existing user was promoted. */
  created: boolean;
  /** Present for a new user, when a password was reset, or when the promoted user had no password. */
  temporaryPassword?: string;
};

/**
 * Creates an owner, or promotes (and re-enables) an existing user to owner.
 * An existing user keeps their password unless `resetPassword` is set or they have none.
 */
export async function createOwner(input: {
  email: string;
  name: string;
  resetPassword?: boolean;
}): Promise<CreateOwnerResult> {
  const db = getDb();
  const email = normalizeEmail(input.email);
  const [existing] = await db.select({ id: authUser.id }).from(authUser).where(eq(authUser.email, email)).limit(1);

  if (!existing) {
    const { user, temporaryPassword } = await createUser({ name: input.name, email, role: 'owner' });
    return { userId: user.id, created: true, temporaryPassword };
  }

  await db.update(authUser).set({ role: 'owner', disabled: false }).where(eq(authUser.id, existing.id));
  if (input.resetPassword || !(await hasCredentialAccount(existing.id))) {
    return { userId: existing.id, created: false, temporaryPassword: await resetCredentialPassword(existing.id) };
  }
  return { userId: existing.id, created: false };
}

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      'reset-password': { type: 'boolean', default: false },
    },
  });
  if (!values.email || !values.name) {
    console.error('Usage: yarn workspace @cirrus/admin create-owner --email <email> --name <name> [--reset-password]');
    process.exitCode = 1;
    return;
  }

  // Local runs read apps/admin/.env.local; on Vercel the variables are already set.
  for (const file of ['.env.local', '.env']) {
    try {
      process.loadEnvFile(file);
    } catch {
      // no such file
    }
  }

  const result = await createOwner({ email: values.email, name: values.name, resetPassword: values['reset-password'] });
  console.log(result.created ? `Created owner ${values.email}.` : `Promoted ${values.email} to owner.`);
  if (result.temporaryPassword) {
    console.log(`Temporary password (shown once, change it after signing in): ${result.temporaryPassword}`);
  } else {
    console.log('Existing password kept. Pass --reset-password to issue a new temporary password.');
  }
}

// Run only when executed directly, so importing this file (the test does) has no side effects.
const entry = process.argv[1];
if (entry && realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

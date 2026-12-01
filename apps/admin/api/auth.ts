import {
  authAccount,
  authRateLimit,
  authSession,
  authUser,
  authVerification,
  getDb,
} from '@cirrus/db';
import { HttpError } from '@cirrus/server';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';

const MIN_SECRET_LENGTH = 32;
const DAY = 60 * 60 * 24;

function createAuth(secret: string, baseURL: string | undefined) {
  return betterAuth({
    secret,
    ...(baseURL ? { baseURL } : {}),
    basePath: '/api/auth',
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema: {
        user: authUser,
        session: authSession,
        account: authAccount,
        verification: authVerification,
        rateLimit: authRateLimit,
      },
    }),
    emailAndPassword: {
      enabled: true,
      // Staff are created by an owner (or the create-owner script), never by sign-up.
      disableSignUp: true,
      minPasswordLength: 10,
    },
    user: {
      additionalFields: {
        // input: false keeps both fields out of reach of sign-up and update-user requests.
        role: { type: 'string', required: true, defaultValue: 'staff', input: false },
        disabled: { type: 'boolean', required: true, defaultValue: false, input: false },
      },
    },
    session: {
      expiresIn: 7 * DAY,
      updateAge: DAY,
      // No cookie cache: disabling a user must take effect on their very next request.
      cookieCache: { enabled: false },
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === 'production',
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const [user] = await getDb()
              .select({ disabled: authUser.disabled })
              .from(authUser)
              .where(eq(authUser.id, session.userId))
              .limit(1);
            if (user?.disabled) {
              throw new APIError('FORBIDDEN', { message: 'This account is disabled.', code: 'ACCOUNT_DISABLED' });
            }
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

let cached: { auth: Auth; secret: string; baseURL: string | undefined } | undefined;

/**
 * The Better Auth instance, created on first use. Env is read at call time, so importing this module
 * never throws. When the secret is missing (or too short), and in production when BETTER_AUTH_URL is
 * missing, this logs which variable is wrong (never its value) and throws a 503 AUTH_NOT_CONFIGURED.
 */
export function getAuth(): Auth {
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL || undefined;

  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    console.error(
      secret
        ? `[auth] BETTER_AUTH_SECRET is shorter than ${MIN_SECRET_LENGTH} characters; admin sign-in is disabled.`
        : '[auth] BETTER_AUTH_SECRET is not set; admin sign-in is disabled.',
    );
    throw new HttpError(503, 'AUTH_NOT_CONFIGURED', 'Admin sign-in is not set up yet.');
  }
  if (!baseURL && process.env.NODE_ENV === 'production') {
    console.error('[auth] BETTER_AUTH_URL is not set; admin sign-in is disabled.');
    throw new HttpError(503, 'AUTH_NOT_CONFIGURED', 'Admin sign-in is not set up yet.');
  }

  if (cached && cached.secret === secret && cached.baseURL === baseURL) return cached.auth;
  const auth = createAuth(secret, baseURL);
  cached = { auth, secret, baseURL };
  return auth;
}

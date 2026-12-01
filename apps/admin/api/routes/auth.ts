import type { Middleware, Router } from '@cirrus/server';
import { getAuth } from '../auth.js';

/**
 * Better Auth answers everything under /api/auth (sign-in, sign-out, get-session, ...). The router has
 * no wildcard routes, so this is mounted as a prefix handler. It returns the Better Auth Response as-is.
 * getAuth() throws 503 AUTH_NOT_CONFIGURED while the secret is missing.
 */
const authHandler: Middleware = (context) => getAuth().handler(context.request);

export function registerAuth(router: Router) {
  router.use('/api/auth', authHandler);
}

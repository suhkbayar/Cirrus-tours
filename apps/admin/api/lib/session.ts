import { HttpError, type Middleware, type RouteContext } from '@cirrus/server';
import { getAuth } from '../auth.js';

export type Role = 'owner' | 'staff';

/** The signed-in admin user, set on `context.locals.user` by requireSession. */
export type SessionUser = { id: string; name: string; email: string; role: Role };

/**
 * Guard for every /api/admin route. Checks configuration first (503), then the session cookie (401).
 * Disabled users are treated as signed out, so disabling takes effect on their next request.
 */
export const requireSession: Middleware = async (context) => {
  const auth = getAuth();
  const session = await auth.api.getSession({ headers: context.request.headers });
  const user = session?.user;
  if (!user || user.disabled) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  }
  const sessionUser: SessionUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === 'owner' ? 'owner' : 'staff',
  };
  context.locals.user = sessionUser;
};

/** Guard for owner-only prefixes. Register it after requireSession. */
export const requireOwner: Middleware = (context) => {
  if (currentUser(context).role !== 'owner') {
    throw new HttpError(403, 'FORBIDDEN', 'Only owners can do this.');
  }
};

/** The signed-in user. Only valid in handlers and guards registered after requireSession. */
export function currentUser(context: RouteContext): SessionUser {
  const user = context.locals.user as SessionUser | undefined;
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  return user;
}

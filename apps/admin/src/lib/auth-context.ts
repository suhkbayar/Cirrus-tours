import { createContext, useContext } from 'react';

export type Role = 'owner' | 'staff';
export type AuthUser = { id: string; name: string; email: string; role: Role };

export type AuthState =
  | { status: 'pending' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: AuthUser }
  // The session check itself failed (offline, 503 while sign-in is not configured, ...).
  | { status: 'error'; message: string };

export type AuthContextValue = {
  state: AuthState;
  /** Throws ApiError on a failed sign-in. */
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Re-checks the session (used by the retry button). */
  refresh: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}

/** The signed-in user. Only call it below <RequireAuth>. */
export function useUser(): AuthUser {
  const { state } = useAuth();
  if (state.status !== 'authenticated') throw new Error('useUser must be used below <RequireAuth>.');
  return state.user;
}

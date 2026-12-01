import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { AuthContext, type AuthContextValue, type AuthState, type AuthUser } from '@/lib/auth-context';

type SessionResponse = { user: { id: string; name: string; email: string; role?: string; disabled?: boolean } } | null;

async function fetchSession(): Promise<AuthState> {
  try {
    // Better Auth answers 200 with `null` when nobody is signed in.
    const session = await api<SessionResponse>('/api/auth/get-session');
    if (!session?.user || session.user.disabled) return { status: 'anonymous' };
    const user: AuthUser = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role === 'owner' ? 'owner' : 'staff',
    };
    return { status: 'authenticated', user };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { status: 'anonymous' };
    return {
      status: 'error',
      message:
        error instanceof ApiError && error.status === 503
          ? 'Admin sign-in is not set up yet.'
          : error instanceof ApiError
            ? error.message
            : 'Could not check your session.',
    };
  }
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'pending' });

  const refresh = useCallback(async () => {
    setState({ status: 'pending' });
    setState(await fetchSession());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchSession().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    await api('/api/auth/sign-in/email', { body: { email, password } });
    setState(await fetchSession());
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api('/api/auth/sign-out', { method: 'POST', body: {} });
    } finally {
      // Even if the request failed, stop showing the signed-in UI; the next check decides the truth.
      setState({ status: 'anonymous' });
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ state, signIn, signOut, refresh }),
    [state, signIn, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

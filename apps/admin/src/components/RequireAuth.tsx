import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/lib/auth-context';

/** Session gate: a neutral loader while checking, a redirect to /login when signed out. */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const { state, refresh } = useAuth();
  const location = useLocation();

  if (state.status === 'pending') {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status" aria-live="polite">
        <span className="size-6 animate-spin rounded-full border-2 border-line border-t-blue" aria-hidden="true" />
        <span className="sr-only">Checking your session…</span>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="max-w-sm text-ink">{state.message}</p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          Try again
        </button>
      </div>
    );
  }

  if (state.status === 'anonymous') {
    const here = `${location.pathname}${location.search}${location.hash}`;
    const to = here === '/' ? '/login' : `/login?next=${encodeURIComponent(here)}`;
    return <Navigate to={to} replace />;
  }

  return <>{children}</>;
}

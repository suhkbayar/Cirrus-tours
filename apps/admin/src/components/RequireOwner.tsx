import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useUser } from '@/lib/auth-context';

/** Owner-only pages. Staff are sent to the dashboard; the API enforces the same rule with a 403. */
export default function RequireOwner({ children }: { children: ReactNode }) {
  const user = useUser();
  if (user.role !== 'owner') return <Navigate to="/" replace />;
  return <>{children}</>;
}

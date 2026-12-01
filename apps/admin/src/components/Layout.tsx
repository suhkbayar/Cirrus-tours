import { NavLink, Outlet } from 'react-router';
import { LayoutDashboard, LogOut, Map, Package, Settings, ShoppingCart, Users, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth, useUser } from '@/lib/auth-context';
import { cn } from '@/lib/utils';

type NavItem = { to: string; label: string; icon: LucideIcon; ownerOnly?: boolean };

const nav: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/orders', label: 'Orders', icon: ShoppingCart },
  { to: '/tours', label: 'Tours', icon: Map },
  { to: '/gear', label: 'Gear', icon: Package },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/staff', label: 'Staff', icon: Users, ownerOnly: true },
];

const roleLabel = { owner: 'Owner', staff: 'Staff' } as const;

export default function Layout() {
  const user = useUser();
  const { signOut } = useAuth();

  async function handleSignOut() {
    try {
      await signOut();
    } catch {
      toast.error('Could not sign out. Try again.');
    }
  }

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 shrink-0 flex-col gap-1 bg-navy p-4 text-white">
        <p className="mb-6 px-3 py-2 text-lg font-semibold tracking-tight">Cirrus Admin</p>
        {nav
          .filter((item) => !item.ownerOnly || user.role === 'owner')
          .map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm text-white/70 hover:bg-white/10 hover:text-white',
                  isActive && 'bg-white/15 text-white',
                )
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}

        <div className="mt-auto flex items-center gap-2 border-t border-white/15 px-3 pt-4">
          <p className="min-w-0 flex-1 truncate text-sm" title={user.email}>
            {user.name} <span className="text-white/60">· {roleLabel[user.role]}</span>
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-white/70 hover:bg-white/10 hover:text-white"
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 p-8">
        <Outlet />
      </main>
    </div>
  );
}

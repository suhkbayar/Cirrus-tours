import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Inbox, LayoutDashboard, LogOut, Map, MessageSquare, Package, Settings, ShoppingCart, Users, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth, useUser } from '@/lib/auth-context';
import { EMPTY_SIDEBAR_BADGES, startBadgeRefresh, type SidebarBadges } from '@/lib/badges';
import { cn } from '@/lib/utils';

type NavItem = { to: string; label: string; icon: LucideIcon; badge?: keyof SidebarBadges; ownerOnly?: boolean };

const nav: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/bookings', label: 'Bookings', icon: Inbox, badge: 'bookingsNew' },
  { to: '/orders', label: 'Orders', icon: ShoppingCart, badge: 'ordersPending' },
  { to: '/reviews', label: 'Reviews', icon: MessageSquare, badge: 'reviewsPending' },
  { to: '/tours', label: 'Tours', icon: Map },
  { to: '/gear', label: 'Gear', icon: Package },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/staff', label: 'Staff', icon: Users, ownerOnly: true },
];

const roleLabel = { owner: 'Owner', staff: 'Staff' } as const;

export default function Layout() {
  const user = useUser();
  const { signOut } = useAuth();
  const [badges, setBadges] = useState<SidebarBadges>(EMPTY_SIDEBAR_BADGES);

  useEffect(() => startBadgeRefresh(setBadges), []);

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
          .map(({ to, label, icon: Icon, badge }) => (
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
              <span className="min-w-0 flex-1">{label}</span>
              {badge && badges[badge] > 0 && (
                <span
                  className="min-w-6 rounded-full bg-white/15 px-2 py-0.5 text-center text-xs font-semibold text-white"
                  aria-label={`${badges[badge]} ${label.toLowerCase()} pending`}
                >
                  {badges[badge] > 99 ? '99+' : badges[badge]}
                </span>
              )}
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

import { NavLink, Navigate, Route, Routes } from 'react-router';
import { LayoutDashboard, Map, Package, ShoppingCart, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import Dashboard from './pages/Dashboard';
import Placeholder from './pages/Placeholder';

const nav: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/orders', label: 'Orders', icon: ShoppingCart },
  { to: '/tours', label: 'Tours', icon: Map },
  { to: '/gear', label: 'Gear', icon: Package },
];

export default function App() {
  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 shrink-0 flex-col gap-1 bg-navy p-4 text-white">
        <p className="mb-6 px-3 py-2 text-lg font-semibold tracking-tight">Cirrus Admin</p>
        {nav.map(({ to, label, icon: Icon }) => (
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
      </aside>
      <main className="flex-1 p-8">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<Placeholder title="Orders" />} />
          <Route path="tours" element={<Placeholder title="Tours" />} />
          <Route path="gear" element={<Placeholder title="Gear" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

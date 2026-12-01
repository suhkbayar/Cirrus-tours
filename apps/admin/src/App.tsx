import { Navigate, Route, Routes } from 'react-router';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import RequireOwner from './components/RequireOwner';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Placeholder from './pages/Placeholder';
import Settings from './pages/Settings';
import Staff from './pages/Staff';

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="orders" element={<Placeholder title="Orders" />} />
        <Route path="tours" element={<Placeholder title="Tours" />} />
        <Route path="gear" element={<Placeholder title="Gear" />} />
        <Route path="settings" element={<Settings />} />
        <Route
          path="staff"
          element={
            <RequireOwner>
              <Staff />
            </RequireOwner>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

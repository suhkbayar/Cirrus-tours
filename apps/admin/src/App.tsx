import { Navigate, Route, Routes } from 'react-router';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import RequireOwner from './components/RequireOwner';
import Bookings from './pages/Bookings';
import Dashboard from './pages/Dashboard';
import Gear from './pages/Gear';
import Login from './pages/Login';
import Orders from './pages/Orders';
import Reviews from './pages/Reviews';
import Settings from './pages/Settings';
import Staff from './pages/Staff';
import TourEditor from './pages/TourEditor';
import Tours from './pages/Tours';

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
        <Route path="bookings" element={<Bookings />} />
        <Route path="orders" element={<Orders />} />
        <Route path="tours" element={<Tours />} />
        <Route path="tours/:id" element={<TourEditor />} />
        <Route path="gear" element={<Gear />} />
        <Route path="settings" element={<Settings />} />
        <Route path="reviews" element={<Reviews />} />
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

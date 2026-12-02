import type { Router } from '@cirrus/server';
import { registerAuth } from './auth.js';
import { registerGear } from './gear.js';
import { registerHealth } from './health.js';
import { registerSettings } from './settings.js';
import { registerStaff } from './staff.js';
import { registerTours } from './tours.js';
import { registerUploads } from './uploads.js';
import { registerBookings } from './bookings.js';
import { registerOrders } from './orders.js';
import { registerReviews } from './reviews.js';
import { registerDashboard } from './dashboard.js';

/** Public routes do not require an admin session. */
export const publicRoutes: Array<(router: Router) => void> = [registerHealth, registerAuth];

/** Admin route registrars, all protected by the /api/admin guard. */
export const adminRoutes: Array<(router: Router) => void> = [
  registerStaff,
  registerSettings,
  // Before registerTours: the first matching route wins, and uploads.ts owns DELETE /api/admin/photos/:id.
  registerUploads,
  registerTours,
  registerBookings,
  registerOrders,
  registerReviews,
  registerDashboard,
  registerGear,
];

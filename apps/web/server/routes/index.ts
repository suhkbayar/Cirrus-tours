import type { Router } from '@cirrus/server';
import { registerBookings } from './bookings.js';
import { registerCatalog } from './catalog.js';
import { registerHealth } from './health.js';
import { registerOrders } from './orders.js';
import { registerReviews } from './reviews.js';
import { registerSettings } from './settings.js';

/** Every route registrar for the web API. Add new feature routes here. */
export const routes: Array<(router: Router) => void> = [registerHealth, registerCatalog, registerSettings, registerOrders, registerBookings, registerReviews];

import type { Router } from '@cirrus/server';
import { registerAuth } from './auth.js';
import { registerHealth } from './health.js';
import { registerSettings } from './settings.js';
import { registerStaff } from './staff.js';

/** Public routes do not require an admin session. */
export const publicRoutes: Array<(router: Router) => void> = [registerHealth, registerAuth];

/** Admin route registrars, all protected by the /api/admin guard. */
export const adminRoutes: Array<(router: Router) => void> = [registerStaff, registerSettings];

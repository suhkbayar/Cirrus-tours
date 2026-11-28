import type { Router } from '@cirrus/server';
import { registerHealth } from './health.js';

/** Public routes do not require an admin session. */
export const publicRoutes: Array<(router: Router) => void> = [registerHealth];

/** Admin route registrars, all protected by the /api/admin guard. */
export const adminRoutes: Array<(router: Router) => void> = [];

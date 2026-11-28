import type { Router } from '@cirrus/server';
import { registerHealth } from './health.js';

/** Every route registrar for the web API. Add new feature routes here. */
export const routes: Array<(router: Router) => void> = [registerHealth];

import type { Router } from '@cirrus/server';
import { registerCatalog } from './catalog.js';
import { registerHealth } from './health.js';
import { registerSettings } from './settings.js';

/** Every route registrar for the web API. Add new feature routes here. */
export const routes: Array<(router: Router) => void> = [registerHealth, registerCatalog, registerSettings];

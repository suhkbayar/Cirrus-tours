import { getAdminBadges, getAdminDashboard } from '@cirrus/db';
import { json, type Router } from '@cirrus/server';

const noStore = { 'cache-control': 'no-store' };

/** At-a-glance admin data and the smaller persistent navigation counts. */
export function registerDashboard(router: Router): void {
  router.get('/api/admin/dashboard', async () => {
    return json(await getAdminDashboard(), { headers: noStore });
  });

  router.get('/api/admin/badges', async () => {
    return json(await getAdminBadges(), { headers: noStore });
  });
}

import { getSettings, settingsUpdateSchema, updateSettings } from '@cirrus/db';
import { json, readJson, type Router } from '@cirrus/server';
import { currentUser, requireOwner } from '../lib/session.js';

const noStore = { 'cache-control': 'no-store' };

/**
 * Site settings for the admin. The /api/admin guard (requireSession) runs first, so both routes need a
 * signed-in user. Reading is open to staff; writing is owner-only.
 */
export function registerSettings(router: Router) {
  router.get('/api/admin/settings', async () => json(await getSettings(), { headers: noStore }));

  router.put('/api/admin/settings', async (context) => {
    // The role check comes before the body is read, so a staff user gets 403 whatever they send.
    await requireOwner(context);
    const patch = await readJson(context.request, settingsUpdateSchema);
    const settings = await updateSettings(patch, currentUser(context).id);
    return json(settings, { headers: noStore });
  });
}

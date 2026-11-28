import { pingDb } from '@cirrus/db';
import { json, type Router } from '@cirrus/server';

/** GET /api/health: confirms the function runs and the database answers. */
export function registerHealth(router: Router) {
  router.get('/api/health', async () => {
    try {
      await pingDb();
      return json({ ok: true, db: 'ok' }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      // The error can name the database host, so it stays in the server log and out of the response.
      console.error('[api] health check: database ping failed', error);
      return json({ ok: false, db: 'unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } });
    }
  });
}

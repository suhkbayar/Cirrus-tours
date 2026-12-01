import { getSettings, toPublicSettings } from '@cirrus/db';
import { json, type Router } from '@cirrus/server';

/** Vercel's CDN keeps a response 5 minutes, then serves it stale for an hour while it refreshes. */
export const SETTINGS_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=3600';

/**
 * GET /api/settings: the public contact settings as one flat object. The route reads every setting and then
 * keeps only the public keys with toPublicSettings, so a test can prove that private keys never get out.
 * A failing query is not caught here: the router answers 500 INTERNAL_ERROR with no-store.
 */
export function registerSettings(router: Router) {
  router.get('/api/settings', async () => {
    const settings = toPublicSettings(await getSettings());
    return json(settings, { headers: { 'cache-control': SETTINGS_CACHE_CONTROL } });
  });
}

import { getPublishedTourBySlug, listActiveGear, listPublishedTours } from '@cirrus/db';
import { HttpError, json, type Router } from '@cirrus/server';

/** Vercel's CDN keeps a response 5 minutes, then serves it stale for a day while it refreshes. */
export const CATALOG_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=86400';

const cacheHeaders = { 'cache-control': CATALOG_CACHE_CONTROL };

/**
 * Public catalog: GET /api/catalog (every tour and gear item) and GET /api/tours/:slug.
 * A failing query is not caught here: the router answers 500 INTERNAL_ERROR with no-store
 * and keeps the error text in the server log.
 */
export function registerCatalog(router: Router) {
  router.get('/api/catalog', async () => {
    const [tours, gear] = await Promise.all([listPublishedTours(), listActiveGear()]);
    return json({ tours, gear, generatedAt: new Date().toISOString() }, { headers: cacheHeaders });
  });

  router.get('/api/tours/:slug', async ({ params }) => {
    const tour = await getPublishedTourBySlug(params.slug);
    if (!tour) throw new HttpError(404, 'TOUR_NOT_FOUND', 'Tour not found');
    return json(tour, { headers: cacheHeaders });
  });
}

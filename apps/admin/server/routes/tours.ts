import {
  AdminTourError,
  addPhoto,
  archiveTour,
  createDeparture,
  createTour,
  deleteDeparture,
  departureCreateSchema,
  departureUpdateSchema,
  duplicateTour,
  getAdminTour,
  listAdminTours,
  photoCreateSchema,
  photoOrderSchema,
  photoUpdateSchema,
  publishTour,
  reorderPhotos,
  restoreTour,
  tourCreateSchema,
  tourDocumentSchema,
  tourListQuerySchema,
  unpublishTour,
  updateDeparture,
  updatePhoto,
  updateTour,
} from '@cirrus/db';
import { HttpError, json, readJson, readQuery, type RouteContext, type Router } from '@cirrus/server';

const noStore = { 'cache-control': 'no-store' };

/** A long itinerary (60 days of EN and MN text) does not fit the default 32 KB body limit. */
const DOCUMENT_MAX_BYTES = 512_000;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const notFoundMessages = {
  TOUR_NOT_FOUND: 'Tour not found.',
  DEPARTURE_NOT_FOUND: 'Departure not found.',
  PHOTO_NOT_FOUND: 'Photo not found.',
} as const;

/** Maps an `AdminTourError` from @cirrus/db to the router's `HttpError`; anything else is rethrown (generic 500). */
export function toHttpError(error: unknown): unknown {
  if (error instanceof AdminTourError) {
    return new HttpError(error.status, error.code, error.message, error.fields);
  }
  return error;
}

/** The `:id` segment; a malformed uuid can match nothing, so it is a 404 rather than a database error. */
function idParam(context: RouteContext, code: keyof typeof notFoundMessages): string {
  const id = context.params.id;
  if (!UUID_PATTERN.test(id)) throw new HttpError(404, code, notFoundMessages[code]);
  return id;
}

/** Runs a database call and sends its result uncached, turning `AdminTourError` into the matching status. */
async function send(work: () => Promise<unknown>, status = 200): Promise<Response> {
  let result: unknown;
  try {
    result = await work();
  } catch (error) {
    throw toHttpError(error);
  }
  return result === undefined
    ? new Response(null, { status: 204, headers: noStore })
    : json(result, { status, headers: noStore });
}

/**
 * Admin tour routes (T40), all behind the /api/admin session guard; staff and owners may both edit tours.
 */
export function registerTours(router: Router): void {
  router.get('/api/admin/tours', (context) =>
    send(() => listAdminTours(readQuery(context.url, tourListQuerySchema))),
  );

  router.post('/api/admin/tours', async (context) => {
    const input = await readJson(context.request, tourCreateSchema);
    return send(() => createTour(input), 201);
  });

  router.get('/api/admin/tours/:id', (context) => {
    const id = idParam(context, 'TOUR_NOT_FOUND');
    return send(() => getAdminTour(id));
  });

  router.put('/api/admin/tours/:id', async (context) => {
    const id = idParam(context, 'TOUR_NOT_FOUND');
    const input = await readJson(context.request, tourDocumentSchema, { maxBytes: DOCUMENT_MAX_BYTES });
    return send(() => updateTour(id, input));
  });

  // Archive, not delete: bookings reference tours. POST /restore undoes it.
  router.delete('/api/admin/tours/:id', (context) => {
    const id = idParam(context, 'TOUR_NOT_FOUND');
    return send(() => archiveTour(id));
  });

  const actions = {
    publish: publishTour,
    unpublish: unpublishTour,
    duplicate: duplicateTour,
    restore: restoreTour,
  } as const;
  for (const [action, run] of Object.entries(actions)) {
    router.post(`/api/admin/tours/:id/${action}`, (context) => {
      const id = idParam(context, 'TOUR_NOT_FOUND');
      return send(() => run(id), action === 'duplicate' ? 201 : 200);
    });
  }

  router.post('/api/admin/tours/:id/departures', async (context) => {
    const id = idParam(context, 'TOUR_NOT_FOUND');
    const input = await readJson(context.request, departureCreateSchema);
    return send(() => createDeparture(id, input), 201);
  });

  router.patch('/api/admin/departures/:id', async (context) => {
    const id = idParam(context, 'DEPARTURE_NOT_FOUND');
    const patch = await readJson(context.request, departureUpdateSchema);
    return send(() => updateDeparture(id, patch));
  });

  router.delete('/api/admin/departures/:id', (context) => {
    const id = idParam(context, 'DEPARTURE_NOT_FOUND');
    return send(() => deleteDeparture(id));
  });

  router.post('/api/admin/tours/:id/photos', async (context) => {
    const id = idParam(context, 'TOUR_NOT_FOUND');
    const input = await readJson(context.request, photoCreateSchema);
    return send(() => addPhoto(id, input), 201);
  });

  router.put('/api/admin/tours/:id/photos/order', async (context) => {
    const id = idParam(context, 'TOUR_NOT_FOUND');
    const { ids } = await readJson(context.request, photoOrderSchema);
    return send(() => reorderPhotos(id, ids));
  });

  router.patch('/api/admin/photos/:id', async (context) => {
    const id = idParam(context, 'PHOTO_NOT_FOUND');
    const patch = await readJson(context.request, photoUpdateSchema);
    return send(() => updatePhoto(id, patch));
  });

  // DELETE /api/admin/photos/:id lives in uploads.ts: it also removes the blob.
}

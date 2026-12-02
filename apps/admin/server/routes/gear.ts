import {
  AdminGearError,
  GEAR_ID_PATTERN,
  createGear,
  gearActiveSchema,
  gearCreateSchema,
  gearOrderSchema,
  gearUpdateSchema,
  listAdminGear,
  reorderGear,
  setGearActive,
  updateGear,
} from '@cirrus/db';
import { HttpError, json, readJson, type RouteContext, type Router } from '@cirrus/server';

const noStore = { 'cache-control': 'no-store' };

/** Maps an `AdminGearError` from @cirrus/db to the router's `HttpError`; anything else is rethrown (generic 500). */
function toHttpError(error: unknown): unknown {
  if (error instanceof AdminGearError) {
    return new HttpError(error.status, error.code, error.message, error.fields);
  }
  return error;
}

/** The `:id` segment; an id that cannot exist is a 404 without touching the database. */
function idParam(context: RouteContext): string {
  const id = context.params.id;
  if (!GEAR_ID_PATTERN.test(id)) throw new HttpError(404, 'GEAR_NOT_FOUND', 'Gear item not found.');
  return id;
}

/** Runs a database call and sends its result uncached, turning `AdminGearError` into the matching status. */
async function send(work: () => Promise<unknown>, status = 200): Promise<Response> {
  let result: unknown;
  try {
    result = await work();
  } catch (error) {
    throw toHttpError(error);
  }
  return json(result, { status, headers: noStore });
}

/**
 * Admin gear routes (T44), all behind the /api/admin session guard; staff and owners may both manage gear.
 * Ids are permanent (carts and orders store them), so there is no delete: deactivate instead.
 */
export function registerGear(router: Router): void {
  router.get('/api/admin/gear', () => send(() => listAdminGear()));

  router.post('/api/admin/gear', async (context) => {
    const input = await readJson(context.request, gearCreateSchema);
    return send(() => createGear(input), 201);
  });

  // Before /:id: the first matching route wins, and "order" would otherwise be read as an id.
  router.put('/api/admin/gear/order', async (context) => {
    const { ids } = await readJson(context.request, gearOrderSchema);
    return send(() => reorderGear(ids));
  });

  router.put('/api/admin/gear/:id', async (context) => {
    const id = idParam(context);
    const input = await readJson(context.request, gearUpdateSchema);
    return send(() => updateGear(id, input));
  });

  router.patch('/api/admin/gear/:id', async (context) => {
    const id = idParam(context);
    const { active } = await readJson(context.request, gearActiveSchema);
    return send(() => setGearActive(id, active));
  });
}

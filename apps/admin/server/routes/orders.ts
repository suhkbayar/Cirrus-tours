import {
  OrderTransitionError,
  countOrdersByStatus,
  getOrderByCode,
  listOrders,
  orderListQuerySchema,
  orderStatusUpdateSchema,
  transitionOrderStatus,
} from '@cirrus/db';
import { HttpError, json, readJson, readQuery, type Router } from '@cirrus/server';
import { currentUser } from '../lib/session.js';

const noStore = { 'cache-control': 'no-store' };

function toOrderHttpError(error: unknown): unknown {
  if (error instanceof OrderTransitionError) {
    const status = error.code === 'ORDER_NOT_FOUND' ? 404 : 409;
    return new HttpError(status, error.code, error.message);
  }
  return error;
}

async function transition(code: string, status: Parameters<typeof transitionOrderStatus>[1], userId: string) {
  try {
    return await transitionOrderStatus(code, status, userId);
  } catch (error) {
    throw toOrderHttpError(error);
  }
}

/** Admin order list, fulfilment detail and status actions, protected by the shared /api/admin guard. */
export function registerOrders(router: Router): void {
  router.get('/api/admin/orders', async (context) => {
    const query = readQuery(context.url, orderListQuerySchema);
    const [{ items, nextCursor }, counts] = await Promise.all([listOrders(query), countOrdersByStatus()]);
    return json({ items, nextCursor, counts }, { headers: noStore });
  });

  router.get('/api/admin/orders/:code', async (context) => {
    const order = await getOrderByCode(context.params.code);
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    return json(order, { headers: noStore });
  });

  router.patch('/api/admin/orders/:code', async (context) => {
    const { status } = await readJson(context.request, orderStatusUpdateSchema);
    const order = await transition(context.params.code, status, currentUser(context).id);
    return json(order, { headers: noStore });
  });
}

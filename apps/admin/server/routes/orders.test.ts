import { createRouter } from '@cirrus/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  listOrders: vi.fn(),
  countOrdersByStatus: vi.fn(),
  getOrderByCode: vi.fn(),
  transitionOrderStatus: vi.fn(),
}));

import {
  OrderTransitionError,
  countOrdersByStatus,
  getOrderByCode,
  listOrders,
  transitionOrderStatus,
} from '@cirrus/db';
import { registerOrders } from './orders.js';

const counts = { all: 4, pending_payment: 1, paid: 1, fulfilled: 1, cancelled: 1 };
const order = {
  id: '2912d30c-6e77-4e20-bfee-d9ec61107cb8',
  code: 'CT-ABCDEFGH',
  status: 'pending_payment' as const,
  contactName: 'Test Customer',
  contactEmail: 'customer@example.com',
  contactPhone: '+976 9911 2233',
  deliveryMethod: 'pickup' as const,
  deliveryAddress: null,
  deliveryDate: null,
  paymentMethod: 'card' as const,
  notes: '',
  totalCents: 500,
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
};

function testRouter() {
  const router = createRouter();
  router.use('/api/admin', (context) => {
    const role = context.request.headers.get('x-test-role');
    if (!role) return new Response('unauthenticated', { status: 401 });
    context.locals.user = { id: `user-${role}`, name: 'Test', email: 'test@example.com', role };
  });
  registerOrders(router);
  return router;
}

function send(method: string, path: string, body?: unknown, role: string | null = 'staff') {
  const headers: Record<string, string> = {};
  if (role) headers['x-test-role'] = role;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return testRouter().handle(
    new Request(`http://localhost${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
  );
}

describe('admin order routes (stubbed database)', () => {
  beforeEach(() => {
    vi.mocked(listOrders).mockResolvedValue({ items: [{ ...order, itemCount: 2 }], nextCursor: 'next-page' });
    vi.mocked(countOrdersByStatus).mockResolvedValue(counts);
    vi.mocked(getOrderByCode).mockResolvedValue({ ...order, items: [] });
    vi.mocked(transitionOrderStatus).mockResolvedValue({ ...order, status: 'paid' });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('answers 401 when signed out and calls nothing', async () => {
    expect((await send('GET', '/api/admin/orders', undefined, null)).status).toBe(401);
    expect(listOrders).not.toHaveBeenCalled();
  });

  it('lists uncached orders with filters, cursor and counts', async () => {
    const cursor = Buffer.from(JSON.stringify({ createdAt: order.createdAt.toISOString(), id: order.id })).toString('base64url');
    const response = await send(
      'GET',
      `/api/admin/orders?status=pending_payment&q=${encodeURIComponent('  TEST  ')}&cursor=${encodeURIComponent(cursor)}`,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ nextCursor: 'next-page', counts, items: [{ code: order.code, itemCount: 2 }] });
    expect(listOrders).toHaveBeenCalledWith({ status: 'pending_payment', q: 'TEST', cursor });
  });

  it('rejects invalid list query values with 422', async () => {
    expect((await send('GET', '/api/admin/orders?status=refunded')).status).toBe(422);
    expect((await send('GET', '/api/admin/orders?cursor=broken')).status).toBe(422);
    expect(listOrders).not.toHaveBeenCalled();
  });

  it('returns an order and its items uncached', async () => {
    const response = await send('GET', `/api/admin/orders/${order.code}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ code: order.code, items: [] });
  });

  it('returns 404 when the order does not exist', async () => {
    vi.mocked(getOrderByCode).mockResolvedValue(undefined);
    const response = await send('GET', '/api/admin/orders/CT-NOTFOUND');
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('ORDER_NOT_FOUND');
  });

  it('validates and applies a transition with the signed-in user id', async () => {
    const response = await send('PATCH', `/api/admin/orders/${order.code}`, { status: 'paid', ignored: true });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(transitionOrderStatus).toHaveBeenCalledWith(order.code, 'paid', 'user-staff');
  });

  it('rejects an unknown status before calling the database', async () => {
    const response = await send('PATCH', `/api/admin/orders/${order.code}`, { status: 'refunded' });
    expect(response.status).toBe(422);
    expect(transitionOrderStatus).not.toHaveBeenCalled();
  });

  it.each([
    ['INVALID_TRANSITION', 409],
    ['ORDER_NOT_FOUND', 404],
  ] as const)('maps %s to %i', async (code, status) => {
    vi.mocked(transitionOrderStatus).mockRejectedValue(new OrderTransitionError(code, `Message for ${code}`));
    const response = await send('PATCH', `/api/admin/orders/${order.code}`, { status: 'cancelled' });
    expect(response.status).toBe(status);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: { code, message: `Message for ${code}` } });
  });

  it('turns unexpected errors into a safe 500', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(transitionOrderStatus).mockRejectedValue(new Error('secret database address'));
    const response = await send('PATCH', `/api/admin/orders/${order.code}`, { status: 'paid' });
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('secret database address');
    spy.mockRestore();
  });
});

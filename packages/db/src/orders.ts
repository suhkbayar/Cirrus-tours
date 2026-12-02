import { randomBytes, randomUUID } from 'node:crypto';
import { and, count, desc, eq, getTableColumns, getTableName, ilike, inArray, lt, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from './client.js';
import { orderItems, orders, type DeliveryMethod, type OrderStatus, type PaymentMethod } from './schema/index.js';

export const ORDER_PAGE_SIZE = 25;

export const ORDER_TRANSITIONS = {
  pending_payment: ['paid', 'cancelled'],
  paid: ['fulfilled', 'cancelled'],
  fulfilled: [],
  cancelled: [],
} as const satisfies Record<OrderStatus, readonly OrderStatus[]>;

export type OrderTransitionErrorCode = 'INVALID_TRANSITION' | 'ORDER_NOT_FOUND';

export class OrderTransitionError extends Error {
  constructor(
    readonly code: OrderTransitionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'OrderTransitionError';
  }
}

type OrderCursor = { createdAt: string; id: string };

function parseOrderCursor(cursor: string): OrderCursor | undefined {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as OrderCursor).createdAt !== 'string' ||
      Number.isNaN(Date.parse((parsed as OrderCursor).createdAt)) ||
      typeof (parsed as OrderCursor).id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test((parsed as OrderCursor).id)
    ) {
      return undefined;
    }
    return parsed as OrderCursor;
  } catch {
    return undefined;
  }
}

function encodeOrderCursor(cursor: OrderCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

const orderStatuses = ['pending_payment', 'paid', 'fulfilled', 'cancelled'] as const satisfies readonly OrderStatus[];

export const orderListQuerySchema = z.object({
  status: z.enum(orderStatuses).optional(),
  q: z.string().trim().max(200).optional(),
  cursor: z.string().refine((value) => parseOrderCursor(value) !== undefined, 'Invalid cursor.').optional(),
});

export const orderStatusUpdateSchema = z.object({ status: z.enum(orderStatuses) });

export type OrderListQuery = z.output<typeof orderListQuerySchema>;

export type OrderCounts = { all: number } & Record<OrderStatus, number>;

export type CreateOrderInput = {
  contact: { name: string; email: string; phone: string };
  delivery: { method: Extract<DeliveryMethod, 'pickup'> } | { method: Extract<DeliveryMethod, 'hotel'>; address: string; date: string };
  payment: PaymentMethod;
  notes?: string;
  /**
   * Line items with name and price already looked up from the catalog on the server.
   * Never pass prices that came from the browser.
   */
  items: { gearId: string; name: string; unitPriceCents: number; quantity: number }[];
};

// No 0/O or 1/I, so codes read cleanly over the phone.
const codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function orderCode() {
  return 'CT-' + Array.from(randomBytes(8), (byte) => codeAlphabet[byte % codeAlphabet.length]).join('');
}

/** Inserts the order and its items in one transaction and returns the stored order. */
export async function createOrder(input: CreateOrderInput) {
  if (input.items.length === 0) throw new Error('An order needs at least one item.');

  const id = randomUUID();
  const totalCents = input.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
  const hotel = input.delivery.method === 'hotel' ? input.delivery : undefined;

  const db = getDb();
  const [[order]] = await db.batch([
    db
      .insert(orders)
      .values({
        id,
        code: orderCode(),
        contactName: input.contact.name,
        contactEmail: input.contact.email,
        contactPhone: input.contact.phone,
        deliveryMethod: input.delivery.method,
        deliveryAddress: hotel?.address,
        deliveryDate: hotel?.date,
        paymentMethod: input.payment,
        notes: input.notes ?? '',
        totalCents,
      })
      .returning(),
    db.insert(orderItems).values(input.items.map((item) => ({ ...item, orderId: id }))),
  ]);
  return order;
}

export async function listOrders({ status, q, cursor }: OrderListQuery = {}) {
  const conditions: SQL[] = [];
  if (status) conditions.push(eq(orders.status, status));
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(or(ilike(orders.code, pattern), ilike(orders.contactEmail, pattern), ilike(orders.contactName, pattern))!);
  }
  if (cursor) {
    const decoded = parseOrderCursor(cursor);
    // Routes reject malformed cursors through orderListQuerySchema. Keep direct callers safe too.
    if (!decoded) throw new Error('Invalid order cursor.');
    // Compare the preserved database timestamp text, rather than a JS Date that would lose microseconds.
    conditions.push(
      or(
        sql`${orders.createdAt} < ${decoded.createdAt}::timestamptz`,
        and(sql`${orders.createdAt} = ${decoded.createdAt}::timestamptz`, lt(orders.id, decoded.id)),
      )!,
    );
  }

  const rows = await getDb()
    .select({
      ...getTableColumns(orders),
      // In a single-table select Drizzle renders ${orders.id} as a bare "id", which inside this subquery would
      // resolve to order_items.id. Qualify the outer column by its table name.
      itemCount: sql<number>`(select coalesce(sum(${orderItems.quantity}), 0)::int from ${orderItems} where ${orderItems.orderId} = ${sql.identifier(getTableName(orders))}.${sql.identifier(orders.id.name)})`,
      cursorCreatedAt: sql<string>`${orders.createdAt}::text`,
    })
    .from(orders)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(ORDER_PAGE_SIZE + 1);

  const hasMore = rows.length > ORDER_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ORDER_PAGE_SIZE) : rows;
  const last = page.at(-1);
  const items = page.map(({ cursorCreatedAt: _cursorCreatedAt, ...item }) => item);
  return {
    items,
    nextCursor:
      hasMore && last ? encodeOrderCursor({ createdAt: last.cursorCreatedAt, id: last.id }) : null,
  };
}

export async function countOrdersByStatus(): Promise<OrderCounts> {
  const rows = await getDb().select({ status: orders.status, count: count() }).from(orders).groupBy(orders.status);
  const counts: OrderCounts = { all: 0, pending_payment: 0, paid: 0, fulfilled: 0, cancelled: 0 };
  for (const row of rows) {
    counts[row.status] = row.count;
    counts.all += row.count;
  }
  return counts;
}

export async function getOrderByCode(code: string) {
  const db = getDb();
  const [order] = await db.select().from(orders).where(eq(orders.code, code));
  if (!order) return undefined;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  return { ...order, items };
}

export async function setOrderStatus(id: string, status: OrderStatus) {
  const [order] = await getDb().update(orders).set({ status }).where(eq(orders.id, id)).returning();
  return order;
}

/** Changes status only when the order's current state permits it. The conditional UPDATE is race-safe. */
export async function transitionOrderStatus(code: string, to: OrderStatus, userId: string) {
  // The schema currently has no order audit field. Keep the actor in the signature for the admin contract.
  void userId;
  const from = orderStatuses.filter((status) => ORDER_TRANSITIONS[status].some((allowed) => allowed === to));
  const [updated] =
    from.length === 0
      ? []
      : await getDb()
          .update(orders)
          .set({ status: to })
          .where(and(eq(orders.code, code), inArray(orders.status, from)))
          .returning();
  if (updated) return updated;

  const [existing] = await getDb().select({ status: orders.status }).from(orders).where(eq(orders.code, code));
  if (!existing) throw new OrderTransitionError('ORDER_NOT_FOUND', 'Order not found.');
  throw new OrderTransitionError(
    'INVALID_TRANSITION',
    `Order ${code} cannot move from ${existing.status} to ${to}.`,
  );
}

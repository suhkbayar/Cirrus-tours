import { randomBytes, randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { getDb } from './client.js';
import { orderItems, orders, type DeliveryMethod, type OrderStatus, type PaymentMethod } from './schema/index.js';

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

export async function listOrders({ status, limit = 50 }: { status?: OrderStatus; limit?: number } = {}) {
  return getDb().query.orders.findMany({
    where: status ? eq(orders.status, status) : undefined,
    orderBy: desc(orders.createdAt),
    limit,
  });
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

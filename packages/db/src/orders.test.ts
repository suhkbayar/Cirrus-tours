import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { getDb } from './client.js';
import { createOrder, getOrderByCode, setOrderStatus, type CreateOrderInput } from './orders.js';
import { orders } from './schema/index.js';
import { describeDb, uniqueEmail } from './test/db.js';

/** Messages and constraint names along an error's `cause` chain. */
function errorChain(error: unknown): string {
  const parts: string[] = [];
  for (let current = error; current instanceof Error; current = current.cause) {
    parts.push(current.message);
    const constraint = (current as { constraint?: unknown }).constraint;
    if (typeof constraint === 'string') parts.push(constraint);
  }
  return parts.join(' | ');
}

describeDb('orders', () => {
  // Only what this run created is ever deleted: by id, plus by the unique emails it generated.
  const createdIds: string[] = [];
  const createdEmails: string[] = [];

  function input(overrides: Partial<CreateOrderInput> = {}): CreateOrderInput {
    const email = uniqueEmail();
    createdEmails.push(email);
    return {
      contact: { name: 'Test Customer', email, phone: '+976 0000 0000' },
      delivery: { method: 'pickup' },
      payment: 'card',
      items: [{ gearId: 'headlamp', name: 'Headlamp', unitPriceCents: 500, quantity: 1 }],
      ...overrides,
    };
  }

  async function place(overrides: Partial<CreateOrderInput> = {}) {
    const order = await createOrder(input(overrides));
    createdIds.push(order.id);
    return order;
  }

  afterEach(async () => {
    const db = getDb();
    // Order items go with their order through the foreign key cascade.
    if (createdIds.length > 0) await db.delete(orders).where(inArray(orders.id, createdIds));
    // Covers an order whose insert failed after partial work.
    if (createdEmails.length > 0) await db.delete(orders).where(inArray(orders.contactEmail, createdEmails));
    createdIds.length = 0;
    createdEmails.length = 0;
  });

  async function countByEmail(email: string) {
    const rows = await getDb().select({ id: orders.id }).from(orders).where(inArray(orders.contactEmail, [email]));
    return rows.length;
  }

  describe('createOrder', () => {
    it('computes totalCents from the items', async () => {
      const order = await place({
        items: [
          { gearId: 'headlamp', name: 'Headlamp', unitPriceCents: 500, quantity: 2 },
          { gearId: 'tent', name: 'Tent', unitPriceCents: 1250, quantity: 1 },
        ],
      });
      expect(order.totalCents).toBe(2250);
      const stored = await getOrderByCode(order.code);
      expect(stored?.totalCents).toBe(2250);
      expect(stored?.status).toBe('pending_payment');
    });

    it('rejects an empty item list and stores nothing', async () => {
      const request = input({ items: [] });
      await expect(createOrder(request)).rejects.toThrow('at least one item');
      expect(await countByEmail(request.contact.email)).toBe(0);
    });
  });

  describe('hotel delivery', () => {
    it('is rejected by the database without an address', async () => {
      const request = input({ delivery: { method: 'hotel', date: '2030-01-15' } as unknown as CreateOrderInput['delivery'] });
      const error = await createOrder(request).then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(Error);
      expect(errorChain(error)).toContain('orders_hotel_delivery_check');
      expect(await countByEmail(request.contact.email)).toBe(0);
    });

    it('is rejected by the database without a date', async () => {
      const request = input({ delivery: { method: 'hotel', address: 'Hotel Mongolia' } as unknown as CreateOrderInput['delivery'] });
      const error = await createOrder(request).then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(Error);
      expect(errorChain(error)).toContain('orders_hotel_delivery_check');
      expect(await countByEmail(request.contact.email)).toBe(0);
    });

    it('is accepted with an address and a date', async () => {
      const order = await place({ delivery: { method: 'hotel', address: 'Hotel Mongolia', date: '2030-01-15' } });
      expect(order.deliveryMethod).toBe('hotel');
      expect(order.deliveryAddress).toBe('Hotel Mongolia');
      expect(order.deliveryDate).toBe('2030-01-15');
    });
  });

  describe('getOrderByCode', () => {
    it('returns the order with its items', async () => {
      const created = await place({
        items: [
          { gearId: 'headlamp', name: 'Headlamp', unitPriceCents: 500, quantity: 2 },
          { gearId: 'tent', name: 'Tent', unitPriceCents: 1250, quantity: 1 },
        ],
      });
      const found = await getOrderByCode(created.code);
      expect(found?.id).toBe(created.id);
      const items = [...(found?.items ?? [])].sort((a, b) => a.gearId.localeCompare(b.gearId));
      expect(items.map(({ gearId, name, unitPriceCents, quantity }) => ({ gearId, name, unitPriceCents, quantity }))).toEqual([
        { gearId: 'headlamp', name: 'Headlamp', unitPriceCents: 500, quantity: 2 },
        { gearId: 'tent', name: 'Tent', unitPriceCents: 1250, quantity: 1 },
      ]);
    });

    it('returns undefined for an unknown code', async () => {
      expect(await getOrderByCode('CT-00000000')).toBeUndefined();
    });
  });

  describe('setOrderStatus', () => {
    it('returns the new status and bumps updatedAt', async () => {
      const created = await place();
      const before = Date.now();
      const updated = await setOrderStatus(created.id, 'paid');
      expect(updated?.status).toBe('paid');
      expect(updated?.updatedAt.getTime()).toBeGreaterThanOrEqual(before);
      expect((await getOrderByCode(created.code))?.status).toBe('paid');
    });
  });

  describe('order codes', () => {
    it('match the documented format and are distinct', async () => {
      const created = [await place(), await place(), await place()];
      const codes = created.map((order) => order.code);
      for (const code of codes) expect(code).toMatch(/^CT-[A-HJ-NP-Z2-9]{8}$/);
      expect(new Set(codes).size).toBe(codes.length);
    });
  });
});

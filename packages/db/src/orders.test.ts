import { randomUUID } from 'node:crypto';
import { inArray, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { getGearByIds } from './catalog.js';
import { getDb } from './client.js';
import {
  ORDER_PAGE_SIZE,
  ORDER_TRANSITIONS,
  OrderTransitionError,
  createOrder,
  getOrderByCode,
  listOrders,
  setOrderStatus,
  transitionOrderStatus,
  type CreateOrderInput,
} from './orders.js';
import { gearItems, orders } from './schema/index.js';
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

  describe('prices come from the database', () => {
    it('stores the total and the item snapshot from the gear rows, as POST /api/orders builds them', async () => {
      const suffix = randomUUID();
      const gearIds = [`test-t20-a-${suffix}`, `test-t20-b-${suffix}`];
      const quantities = [3, 2];
      const db = getDb();
      try {
        await db.insert(gearItems).values([
          { id: gearIds[0], nameEn: 'T20 Test Lamp', whyEn: 'test', priceCents: 1234, photoUrl: '/photos/test.webp' },
          { id: gearIds[1], nameEn: 'T20 Test Tent', whyEn: 'test', priceCents: 5678, photoUrl: '/photos/test.webp' },
        ]);

        const rows = await getGearByIds(gearIds);
        expect(rows).toHaveLength(2);
        const items = gearIds.map((id, index) => {
          const gear = rows.find((row) => row.id === id)!;
          return { gearId: gear.id, name: gear.name, unitPriceCents: gear.priceCents, quantity: quantities[index] };
        });

        const order = await place({ items });

        expect(order.totalCents).toBe(1234 * 3 + 5678 * 2);
        const stored = await getOrderByCode(order.code);
        expect(stored?.totalCents).toBe(15058);
        const snapshot = [...(stored?.items ?? [])]
          .sort((a, b) => a.gearId.localeCompare(b.gearId))
          .map(({ gearId, name, unitPriceCents, quantity }) => ({ gearId, name, unitPriceCents, quantity }));
        expect(snapshot).toEqual([
          { gearId: gearIds[0], name: 'T20 Test Lamp', unitPriceCents: 1234, quantity: 3 },
          { gearId: gearIds[1], name: 'T20 Test Tent', unitPriceCents: 5678, quantity: 2 },
        ]);
      } finally {
        await db.delete(gearItems).where(inArray(gearItems.id, gearIds));
      }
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

  describe('admin order listing', () => {
    it('searches code, email and customer name case-insensitively', async () => {
      const marker = randomUUID();
      const byName = await place({ contact: { name: `Search Name ${marker}`, email: uniqueEmail(), phone: '+976 1' } });
      const byEmail = await place({ contact: { name: 'Other', email: `find-${marker}@example.com`, phone: '+976 2' } });
      createdEmails.push(byName.contactEmail, byEmail.contactEmail);

      expect((await listOrders({ q: marker.toUpperCase() })).items.map((row) => row.id).sort()).toEqual(
        [byName.id, byEmail.id].sort(),
      );
      expect((await listOrders({ q: byName.code.toLowerCase() })).items.map((row) => row.id)).toEqual([byName.id]);
    });

    it('keeps cursor pages stable when createdAt values tie', async () => {
      const marker = `Page ${randomUUID()}`;
      const made = await Promise.all(
        Array.from({ length: ORDER_PAGE_SIZE + 2 }, () =>
          place({ contact: { name: marker, email: uniqueEmail(), phone: '+976 3' } }),
        ),
      );
      createdEmails.push(...made.map((row) => row.contactEmail));
      const tiedAt = new Date('2026-01-02T03:04:05.000Z');
      await getDb().update(orders).set({ createdAt: tiedAt }).where(inArray(orders.id, made.map((row) => row.id)));

      const first = await listOrders({ q: marker });
      const second = await listOrders({ q: marker, cursor: first.nextCursor! });
      const ids = [...first.items, ...second.items].map((row) => row.id);

      expect(first.items).toHaveLength(ORDER_PAGE_SIZE);
      expect(second.items).toHaveLength(2);
      expect(new Set(ids).size).toBe(ORDER_PAGE_SIZE + 2);
      expect(ids).toEqual([...ids].sort().reverse());
      expect(second.nextCursor).toBeNull();
    });

    it('returns the total quantity of line items for each row', async () => {
      const order = await place({
        items: [
          { gearId: 'headlamp', name: 'Headlamp', unitPriceCents: 500, quantity: 2 },
          { gearId: 'tent', name: 'Tent', unitPriceCents: 1250, quantity: 3 },
        ],
      });
      const found = (await listOrders({ q: order.code })).items[0];
      expect(found.itemCount).toBe(5);
    });
  });

  describe('status transitions', () => {
    it('defines only the allowed transition table', () => {
      expect(ORDER_TRANSITIONS).toEqual({
        pending_payment: ['paid', 'cancelled'],
        paid: ['fulfilled', 'cancelled'],
        fulfilled: [],
        cancelled: [],
      });
    });

    it('moves pending_payment to paid and paid to fulfilled', async () => {
      const order = await place();
      expect((await transitionOrderStatus(order.code, 'paid', 'test-user')).status).toBe('paid');
      expect((await transitionOrderStatus(order.code, 'fulfilled', 'test-user')).status).toBe('fulfilled');
    });

    it('rejects invalid and final-state transitions', async () => {
      const order = await place();
      const error = await transitionOrderStatus(order.code, 'fulfilled', 'test-user').catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(OrderTransitionError);
      expect(error).toMatchObject({ code: 'INVALID_TRANSITION' });

      await getDb().update(orders).set({ status: 'cancelled' }).where(sql`${orders.id} = ${order.id}`);
      await expect(transitionOrderStatus(order.code, 'paid', 'test-user')).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    });

    it('distinguishes an unknown order', async () => {
      await expect(transitionOrderStatus('CT-UNKNOWN2', 'paid', 'test-user')).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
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

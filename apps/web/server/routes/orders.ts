import { createOrder, getGearByIds, getSettings } from '@cirrus/db';
import type { OrderConfirmation, OrderRequest } from '@cirrus/db/types';
import { fakeReference, HttpError, isHoneypotTripped, json, rateLimit, readJson, z, type Router } from '@cirrus/server';
import { sendOrderEmails } from '../emails/order.js';

const TIME_ZONE = 'Asia/Ulaanbaatar';
const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's date in Ulaanbaatar as YYYY-MM-DD. Reads the clock on every call. */
function todayInUlaanbaatar(): string {
  const parts = Object.fromEntries(dateFormat.formatToParts(new Date()).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** True for a real calendar date written as YYYY-MM-DD (rejects 2030-02-31). */
function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const deliveryDate = z
  .string()
  .refine(isRealDate, 'Use a real date as YYYY-MM-DD.')
  // YYYY-MM-DD strings sort the same as the dates they name.
  .refine((value) => !isRealDate(value) || value >= todayInUlaanbaatar(), 'Choose today or a later date.');

const orderSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1)
    .max(30)
    .superRefine((items, ctx) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        if (seen.has(item.id)) ctx.addIssue({ code: 'custom', message: 'Each item can only appear once.', path: [index] });
        seen.add(item.id);
      });
    }),
  contact: z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().max(254).pipe(z.email()),
    phone: z
      .string()
      .trim()
      .min(5)
      .max(40)
      .regex(/^[0-9 +\-()]+$/, 'Use digits, spaces and + - ( ) only.'),
  }),
  delivery: z.discriminatedUnion('method', [
    z.object({ method: z.literal('pickup') }),
    z.object({
      method: z.literal('hotel'),
      address: z.string().trim().min(1).max(300),
      date: deliveryDate,
    }),
  ]),
  payment: z.enum(['card', 'qpay', 'bank']),
  // A missing note is an empty one.
  notes: z.string().max(2000).default(''),
  expectedTotalCents: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  // Honeypot: a hidden form field that people never fill in. See the handler.
  website: z.string().max(500).optional(),
}) satisfies z.ZodType<OrderRequest>;

/** 5 orders per client per 10 minutes. Every POST counts, valid or not. */
const limitOrders = rateLimit({ bucket: 'orders', limit: 5, windowSeconds: 600 });

/**
 * POST /api/orders. The browser sends item ids and quantities; names, prices and the total come from the
 * database. `expectedTotalCents` is only compared with the server's total: a mismatch is a 409 and no order.
 * The response never repeats contact details. A filled `website` field is a bot: it gets the normal 201 with a
 * made-up code, and nothing is looked up, stored or emailed.
 */
export function registerOrders(router: Router) {
  router.post('/api/orders', async (context) => {
    await limitOrders(context);
    const { request } = context;
    const { website, ...order } = await readJson(request, orderSchema);

    if (isHoneypotTripped(website)) {
      const fake: OrderConfirmation = { orderId: fakeReference('CT'), status: 'pending_payment' };
      return json(fake, { status: 201, headers: { 'cache-control': 'no-store' } });
    }

    const rows = await getGearByIds(order.items.map((item) => item.id));
    const gearById = new Map(rows.map((row) => [row.id, row]));

    const unavailable: Record<string, string> = {};
    order.items.forEach((item, index) => {
      const gear = gearById.get(item.id);
      if (!gear || !gear.active) unavailable[`items.${index}`] = 'This item is no longer available.';
    });
    if (Object.keys(unavailable).length > 0) {
      throw new HttpError(422, 'ITEM_UNAVAILABLE', 'Some items are no longer available.', unavailable);
    }

    const lines = order.items.map((item) => {
      const gear = gearById.get(item.id)!;
      return { gearId: gear.id, name: gear.name, unitPriceCents: gear.priceCents, quantity: item.quantity };
    });
    const totalCents = lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
    if (totalCents !== order.expectedTotalCents) {
      throw new HttpError(409, 'PRICE_CHANGED', 'Some prices have changed. Please review your cart.');
    }

    const created = await createOrder({
      contact: order.contact,
      delivery: order.delivery,
      payment: order.payment,
      notes: order.notes,
      items: lines,
    });

    // The order is stored. Nothing below may turn the 201 into an error.
    try {
      const settings = await getSettings();
      await sendOrderEmails(
        {
          code: created.code,
          contact: order.contact,
          delivery: order.delivery,
          payment: order.payment,
          notes: order.notes,
          lines,
          totalCents,
        },
        settings,
      );
    } catch {
      console.error(`order email failed code=${created.code}`);
    }

    const confirmation: OrderConfirmation = { orderId: created.code, status: 'pending_payment' };
    return json(confirmation, { status: 201, headers: { 'cache-control': 'no-store' } });
  });
}

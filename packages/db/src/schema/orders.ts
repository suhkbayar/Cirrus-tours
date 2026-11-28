import { sql } from 'drizzle-orm';
import { check, date, index, integer, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const deliveryMethod = pgEnum('delivery_method', ['pickup', 'hotel']);
export const paymentMethod = pgEnum('payment_method', ['card', 'qpay', 'bank']);
export const orderStatus = pgEnum('order_status', ['pending_payment', 'paid', 'fulfilled', 'cancelled']);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Short reference shown to the customer, e.g. CT-8F3K2M9Q. */
    code: text('code').notNull().unique(),
    status: orderStatus('status').notNull().default('pending_payment'),
    contactName: text('contact_name').notNull(),
    contactEmail: text('contact_email').notNull(),
    contactPhone: text('contact_phone').notNull(),
    deliveryMethod: deliveryMethod('delivery_method').notNull(),
    /** Hotel deliveries only. */
    deliveryAddress: text('delivery_address'),
    /** Hotel deliveries only. */
    deliveryDate: date('delivery_date'),
    paymentMethod: paymentMethod('payment_method').notNull(),
    notes: text('notes').notNull().default(''),
    /** Order total in US cents, computed on the server from the line items. */
    totalCents: integer('total_cents').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('orders_status_created_at_idx').on(t.status, t.createdAt),
    check('orders_total_cents_check', sql`${t.totalCents} >= 0`),
    check(
      'orders_hotel_delivery_check',
      sql`${t.deliveryMethod} <> 'hotel' or (${t.deliveryAddress} is not null and ${t.deliveryDate} is not null)`,
    ),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    /** Catalog id from apps/web gear.ts, e.g. "headlamp". */
    gearId: text('gear_id').notNull(),
    /** Name and price as they were when the order was placed, so later catalog edits don't rewrite history. */
    name: text('name').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    index('order_items_order_id_idx').on(t.orderId),
    check('order_items_quantity_check', sql`${t.quantity} > 0`),
    check('order_items_unit_price_cents_check', sql`${t.unitPriceCents} >= 0`),
  ],
);

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderItem = typeof orderItems.$inferSelect;
export type NewOrderItem = typeof orderItems.$inferInsert;
export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type DeliveryMethod = (typeof deliveryMethod.enumValues)[number];
export type PaymentMethod = (typeof paymentMethod.enumValues)[number];

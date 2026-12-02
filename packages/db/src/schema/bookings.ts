import { sql } from 'drizzle-orm';
import { boolean, check, date, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { departures, tours } from './catalog.js';

export const bookingStatus = pgEnum('booking_status', ['new', 'contacted', 'confirmed', 'cancelled']);
export const tripDirection = pgEnum('trip_direction', ['inbound', 'outbound']);
export const contactChannel = pgEnum('contact_channel', ['email', 'whatsapp', 'phone']);

/** Gear as the customer saw it. Name and price come from the database at booking time, for reference only. */
export type BookingGearLine = {
  gearId: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
};

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Short reference shown to the customer, e.g. BK-8F3K2M9Q. */
    code: text('code').notNull().unique(),
    status: bookingStatus('status').notNull().default('new'),
    direction: tripDirection('direction').notNull(),

    tourId: uuid('tour_id').references(() => tours.id, { onDelete: 'set null' }),
    /** The tour's English name when the request was made, so later edits don't rewrite history. */
    tourName: text('tour_name'),
    departureId: uuid('departure_id').references(() => departures.id, { onDelete: 'set null' }),
    /** Outbound trips only. */
    destination: text('destination'),
    dateFrom: date('date_from'),
    dateTo: date('date_to'),
    datesFlexible: boolean('dates_flexible').notNull(),
    adults: integer('adults').notNull(),
    children: integer('children').notNull().default(0),
    interests: text('interests').array().notNull().default([]),
    /** DIETARY_OPTIONS labels; empty only for requests made before the field existed. */
    dietary: text('dietary').array().notNull().default([]),
    /** Free text for the 'Other' dietary option. */
    dietaryOther: text('dietary_other').notNull().default(''),
    notes: text('notes').notNull().default(''),
    gift: boolean('gift').notNull().default(false),

    contactName: text('contact_name').notNull(),
    contactEmail: text('contact_email').notNull(),
    contactPhone: text('contact_phone'),
    preferredChannel: contactChannel('preferred_channel').notNull().default('email'),

    /** Snapshot for reference only. Gear is bought through checkout. */
    gear: jsonb('gear').$type<BookingGearLine[]>().notNull().default([]),

    staffNotes: text('staff_notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true }).notNull().defaultNow(),
    /** Staff user id of the last status change; null until staff change it. */
    statusChangedBy: text('status_changed_by'),
  },
  (t) => [
    index('bookings_status_created_at_idx').on(t.status, t.createdAt),
    index('bookings_tour_id_idx').on(t.tourId),
    index('bookings_departure_id_idx').on(t.departureId),
    check('bookings_adults_check', sql`${t.adults} between 1 and 50`),
    check('bookings_children_check', sql`${t.children} between 0 and 50`),
    check('bookings_outbound_destination_check', sql`${t.direction} <> 'outbound' or ${t.destination} is not null`),
    check('bookings_dates_order_check', sql`${t.dateTo} >= ${t.dateFrom}`),
    check('bookings_dates_required_check', sql`${t.datesFlexible} or ${t.dateFrom} is not null`),
  ],
);

export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;
export type BookingStatus = (typeof bookingStatus.enumValues)[number];
export type TripDirection = (typeof tripDirection.enumValues)[number];
export type ContactChannel = (typeof contactChannel.enumValues)[number];

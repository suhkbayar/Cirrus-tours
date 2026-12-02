import { sql } from 'drizzle-orm';
import { char, check, index, integer, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tours } from './catalog.js';

export const reviewStatus = pgEnum('review_status', ['pending', 'approved', 'hidden']);

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Null for a review of the company in general, or after the tour was deleted. */
    tourId: uuid('tour_id').references(() => tours.id, { onDelete: 'set null' }),
    /** 1 to 80 characters. */
    name: text('name').notNull(),
    /** ISO 3166-1 alpha-2, upper case. The format is checked, not the list of countries. */
    countryCode: char('country_code', { length: 2 }),
    rating: integer('rating').notNull(),
    /** 20 to 2000 characters. */
    text: text('text').notNull(),
    /** "YYYY-MM", the month of the trip. */
    tripMonth: text('trip_month'),
    /** Private: never returned by a public route. */
    email: text('email'),
    status: reviewStatus('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    moderatedAt: timestamp('moderated_at', { withTimezone: true }),
    /** Staff user id of the last moderation; null until staff moderate it. */
    moderatedBy: text('moderated_by'),
  },
  (t) => [
    index('reviews_tour_status_created_idx').on(t.tourId, t.status, t.createdAt.desc()),
    check('reviews_rating_check', sql`${t.rating} between 1 and 5`),
    check('reviews_name_check', sql`char_length(${t.name}) between 1 and 80`),
    check('reviews_text_check', sql`char_length(${t.text}) between 20 and 2000`),
    check('reviews_country_code_check', sql`${t.countryCode} is null or ${t.countryCode} ~ '^[A-Z]{2}$'`),
    check(
      'reviews_trip_month_check',
      sql`${t.tripMonth} is null or ${t.tripMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`,
    ),
  ],
);

export type Review = typeof reviews.$inferSelect;
export type NewReview = typeof reviews.$inferInsert;
export type ReviewStatus = (typeof reviewStatus.enumValues)[number];

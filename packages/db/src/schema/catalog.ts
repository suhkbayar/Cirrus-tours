import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { InclusionDTO, TourVideoDTO } from '../types.js';

// Keep these values in sync with REGIONS and SEASONS in ../types.ts (a db test checks it).
export const tourRegion = pgEnum('tour_region', ['gobi', 'altai', 'khuvsgul', 'central']);
export const season = pgEnum('season', ['spring', 'summer', 'autumn', 'winter']);
export const tourStatus = pgEnum('tour_status', ['draft', 'published', 'archived']);
export const difficulty = pgEnum('difficulty', ['easy', 'moderate', 'challenging']);

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const tours = pgTable(
  'tours',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** The tour id used in URLs, e.g. "gobi-desert-odyssey". */
    slug: text('slug').notNull().unique(),
    status: tourStatus('status').notNull().default('draft'),

    region: tourRegion('region').notNull(),
    days: integer('days').notNull(),
    seasons: season('seasons').array().notNull(),
    difficulty: difficulty('difficulty'),
    maxGroup: integer('max_group'),

    nameEn: text('name_en').notNull(),
    nameMn: text('name_mn'),
    typeEn: text('type_en').notNull(),
    typeMn: text('type_mn'),
    timingEn: text('timing_en').notNull(),
    timingMn: text('timing_mn'),
    introductionEn: text('introduction_en').notNull(),
    introductionMn: text('introduction_mn'),

    /** Lowest price per person in US cents, when known. */
    priceFromCents: integer('price_from_cents'),
    inclusions: jsonb('inclusions').$type<InclusionDTO[]>().notNull().default([]),

    /** Shown in the home page's "Find your Mongolia" carousel, in sort_order. */
    featured: boolean('featured').notNull().default(false),
    /** The looping card clip and its poster frame; null shows the cover photo instead. */
    video: jsonb('video').$type<TourVideoDTO>(),

    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (t) => [
    index('tours_status_sort_order_idx').on(t.status, t.sortOrder),
    check('tours_days_check', sql`${t.days} > 0`),
    check('tours_max_group_check', sql`${t.maxGroup} > 0`),
    check('tours_price_from_cents_check', sql`${t.priceFromCents} >= 0`),
  ],
);

/**
 * Photos of a tour. Position 0 is the cover.
 *
 * The unique index on (tour_id, position) is not deferrable (Drizzle cannot express that), so
 * reordering is a two-step update: first move every affected row out of range
 * (`position = position + 1000`), then set the final positions. The same note is in ../catalog.ts.
 */
export const tourPhotos = pgTable(
  'tour_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tourId: uuid('tour_id')
      .notNull()
      .references(() => tours.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    altEn: text('alt_en').notNull(),
    altMn: text('alt_mn'),
    width: integer('width'),
    height: integer('height'),
    position: integer('position').notNull(),
  },
  (t) => [uniqueIndex('tour_photos_tour_id_position_idx').on(t.tourId, t.position)],
);

export const tourDays = pgTable(
  'tour_days',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tourId: uuid('tour_id')
      .notNull()
      .references(() => tours.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),

    /** Label such as "Days 1–2". */
    daysLabelEn: text('days_label_en').notNull(),
    daysLabelMn: text('days_label_mn'),
    titleEn: text('title_en').notNull(),
    titleMn: text('title_mn'),
    descriptionEn: text('description_en').notNull(),
    descriptionMn: text('description_mn'),
    placeEn: text('place_en').notNull(),
    placeMn: text('place_mn'),

    overnightEn: text('overnight_en'),
    overnightMn: text('overnight_mn'),
    /** Distance or drive time. */
    driveEn: text('drive_en'),
    driveMn: text('drive_mn'),
    /** Subset of breakfast | lunch | dinner. */
    meals: text('meals').array().notNull().default([]),

    photoId: uuid('photo_id').references(() => tourPhotos.id, { onDelete: 'set null' }),
    /** Google Street View embed address (see `panoramaEmbedUrl` in types.ts), null when the day has no 360° view. */
    panoramaUrl: text('panorama_url'),
  },
  (t) => [
    uniqueIndex('tour_days_tour_id_position_idx').on(t.tourId, t.position),
    check('tour_days_meals_check', sql`${t.meals} <@ array['breakfast', 'lunch', 'dinner']::text[]`),
  ],
);

export const departures = pgTable(
  'departures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tourId: uuid('tour_id')
      .notNull()
      .references(() => tours.id, { onDelete: 'cascade' }),
    startDate: date('start_date').notNull(),
    capacity: integer('capacity').notNull(),
    seatsTaken: integer('seats_taken').notNull().default(0),
    /** Price per person in US cents. */
    priceCents: integer('price_cents').notNull(),
    noteEn: text('note_en'),
    noteMn: text('note_mn'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('departures_tour_id_start_date_idx').on(t.tourId, t.startDate),
    check('departures_capacity_check', sql`${t.capacity} > 0`),
    check('departures_seats_taken_check', sql`${t.seatsTaken} between 0 and ${t.capacity}`),
    check('departures_price_cents_check', sql`${t.priceCents} >= 0`),
  ],
);

export const gearItems = pgTable(
  'gear_items',
  {
    /** Slug id that carts and order_items store, e.g. "headlamp". */
    id: text('id').primaryKey(),
    nameEn: text('name_en').notNull(),
    nameMn: text('name_mn'),
    whyEn: text('why_en').notNull(),
    whyMn: text('why_mn'),
    /** Price in US cents. */
    priceCents: integer('price_cents').notNull(),
    photoUrl: text('photo_url').notNull(),

    merch: boolean('merch').notNull().default(false),
    essential: boolean('essential').notNull().default(false),
    /** Null means "suggest for any region". */
    regions: tourRegion('regions').array(),
    /** Null means "suggest in any season". */
    seasons: season('seasons').array(),
    /** Planner interests (INTERESTS in types.ts); null means untagged. */
    interests: text('interests').array(),

    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('gear_items_active_sort_order_idx').on(t.active, t.sortOrder),
    check('gear_items_price_cents_check', sql`${t.priceCents} >= 0`),
  ],
);

export const toursRelations = relations(tours, ({ many }) => ({
  photos: many(tourPhotos),
  // Not `days`: that is a column of `tours`, and a relation with a column's name overwrites it in
  // relational query results.
  itineraryDays: many(tourDays),
  departures: many(departures),
}));

export const tourPhotosRelations = relations(tourPhotos, ({ one }) => ({
  tour: one(tours, { fields: [tourPhotos.tourId], references: [tours.id] }),
}));

export const tourDaysRelations = relations(tourDays, ({ one }) => ({
  tour: one(tours, { fields: [tourDays.tourId], references: [tours.id] }),
  photo: one(tourPhotos, { fields: [tourDays.photoId], references: [tourPhotos.id] }),
}));

export const departuresRelations = relations(departures, ({ one }) => ({
  tour: one(tours, { fields: [departures.tourId], references: [tours.id] }),
}));

export type Tour = typeof tours.$inferSelect;
export type NewTour = typeof tours.$inferInsert;
export type TourPhoto = typeof tourPhotos.$inferSelect;
export type NewTourPhoto = typeof tourPhotos.$inferInsert;
export type TourDay = typeof tourDays.$inferSelect;
export type NewTourDay = typeof tourDays.$inferInsert;
export type Departure = typeof departures.$inferSelect;
export type NewDeparture = typeof departures.$inferInsert;
export type GearItem = typeof gearItems.$inferSelect;
export type NewGearItem = typeof gearItems.$inferInsert;
export type TourStatus = (typeof tourStatus.enumValues)[number];

import { randomUUID } from 'node:crypto';
import { and, asc, eq, gt, gte, like, ne, notExists, notInArray, sql, type SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { z } from 'zod';
import { minDeparturePriceCents, seatsLeft, type TourRow } from './catalog.js';
import { getDb } from './client.js';
import {
  bookings,
  departures,
  tourDays,
  tourPhotos,
  tours,
  type Departure,
  type Tour,
  type TourDay,
  type TourPhoto,
  type TourStatus,
} from './schema/index.js';
import {
  MEALS,
  REGIONS,
  SEASONS,
  panoramaEmbedUrl,
  type InclusionDTO,
  type Meal,
  type RegionId,
  type SeasonId,
  type TourDifficulty,
  type TourVideoDTO,
} from './types.js';

/*
 * Admin tours (T40): the reads and writes behind the admin tour list and editor.
 *
 * This file cannot throw `HttpError` (@cirrus/db does not depend on @cirrus/server). It throws
 * `AdminTourError` instead, and apps/admin/server/routes/tours.ts maps it with `ADMIN_TOUR_ERROR_STATUS`.
 *
 * Reordering photos and days uses the two-step +1000 shift described at the top of ./catalog.ts.
 */

// ---------------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------------

/** HTTP status for each error code. The route layer turns `AdminTourError` into `HttpError(status, code, …)`. */
export const ADMIN_TOUR_ERROR_STATUS = {
  TOUR_NOT_FOUND: 404,
  DEPARTURE_NOT_FOUND: 404,
  PHOTO_NOT_FOUND: 404,
  STALE_TOUR: 409,
  SLUG_TAKEN: 409,
  CAPACITY_BELOW_TAKEN: 409,
  DEPARTURE_HAS_BOOKINGS: 409,
  NOT_PUBLISHABLE: 422,
  SLUG_LOCKED: 422,
  VALIDATION_FAILED: 422,
} as const;

export type AdminTourErrorCode = keyof typeof ADMIN_TOUR_ERROR_STATUS;

export const STALE_TOUR_MESSAGE = 'This tour was changed by someone else. Reload to see their changes.';

export class AdminTourError extends Error {
  constructor(
    readonly code: AdminTourErrorCode,
    message: string,
    /** Dotted field path -> message, like the `fields` of a 422 from readJson. */
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AdminTourError';
  }

  get status(): number {
    return ADMIN_TOUR_ERROR_STATUS[this.code];
  }
}

// ---------------------------------------------------------------------------------------------------
// Response shapes (JSON: dates are ISO strings, date-only values are YYYY-MM-DD)
// ---------------------------------------------------------------------------------------------------

/** Percentages 0–100, rounded, of the translatable fields that are non-empty in each language. */
export type TourCompleteness = { en: number; mn: number };

export type AdminTourListItem = {
  id: string;
  slug: string;
  status: TourStatus;
  nameEn: string;
  region: RegionId;
  days: number;
  /** The tour's own price, or else the lowest upcoming departure price, or null. */
  priceFromCents: number | null;
  /** URL of the position-0 photo. */
  coverUrl: string | null;
  /** Soonest upcoming departure (start_date >= current_date), YYYY-MM-DD. */
  nextDepartureDate: string | null;
  upcomingDepartureCount: number;
  completeness: TourCompleteness;
  updatedAt: string;
};

export type AdminTourPhoto = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  altEn: string;
  altMn: string | null;
  /** 0 is the cover. */
  position: number;
};

export type AdminTourDay = {
  id: string;
  position: number;
  daysLabelEn: string;
  daysLabelMn: string | null;
  titleEn: string;
  titleMn: string | null;
  descriptionEn: string;
  descriptionMn: string | null;
  placeEn: string;
  placeMn: string | null;
  overnightEn: string | null;
  overnightMn: string | null;
  driveEn: string | null;
  driveMn: string | null;
  meals: Meal[];
  /** One of this tour's photos, or null. */
  photoId: string | null;
  /** Google Street View embed address, or null. */
  panoramaUrl: string | null;
};

export type AdminDeparture = {
  id: string;
  /** YYYY-MM-DD. */
  startDate: string;
  capacity: number;
  seatsTaken: number;
  seatsLeft: number;
  priceCents: number;
  noteEn: string | null;
  noteMn: string | null;
};

/** The full tour for the editor (GET/POST/PUT responses). */
export type AdminTour = {
  id: string;
  slug: string;
  status: TourStatus;
  region: RegionId;
  /** Number of days (the column). The itinerary is `itinerary`. */
  days: number;
  seasons: SeasonId[];
  difficulty: TourDifficulty | null;
  maxGroup: number | null;
  nameEn: string;
  nameMn: string | null;
  typeEn: string;
  typeMn: string | null;
  timingEn: string;
  timingMn: string | null;
  introductionEn: string;
  introductionMn: string | null;
  /** The stored value; null means "use the lowest upcoming departure price". */
  priceFromCents: number | null;
  inclusions: InclusionDTO[];
  /** Shown in the home page carousel. Saved with the document (PUT). */
  featured: boolean;
  /** The card clip. Saved by its own requests (PUT/DELETE /api/admin/tours/:id/video), like photos. */
  video: TourVideoDTO | null;
  /** True once the tour has ever been published; the slug is then locked. */
  slugLocked: boolean;
  publishedAt: string | null;
  createdAt: string;
  /** Send this back unchanged in the PUT body (stale-write check). */
  updatedAt: string;
  completeness: TourCompleteness;
  /** Ordered by position. */
  photos: AdminTourPhoto[];
  /** Ordered by position. */
  itinerary: AdminTourDay[];
  /** Every departure, past ones included, soonest first. */
  departures: AdminDeparture[];
};

// ---------------------------------------------------------------------------------------------------
// Input schemas (shared by the route layer and the functions)
// ---------------------------------------------------------------------------------------------------

const regionIds = REGIONS.map((region) => region.id) as [RegionId, ...RegionId[]];
const seasonIds = SEASONS.map((season) => season.id) as [SeasonId, ...SeasonId[]];
const statuses = ['draft', 'published', 'archived'] as const satisfies readonly TourStatus[];

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => text(max).nullable().default(null);

/** Lowercase ASCII words joined by single hyphens, as produced by `slugify`. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const tourListQuerySchema = z.object({ status: z.enum(statuses).optional() });

export const tourCreateSchema = z.object({
  nameEn: text(200).min(1, 'Required'),
  /** The New tour dialog no longer asks for it: new tours start in the first region and the editor's Basics sets it. */
  region: z.enum(regionIds).default(regionIds[0]),
  days: z.number().int().min(1).max(60),
});

const inclusionSchema = z.object({
  kind: z.enum(['included', 'excluded']),
  textEn: text(300).min(1, 'Required'),
  textMn: text(300).optional(),
});

export const tourDayInputSchema = z.object({
  /** Missing = a new day. An id must belong to this tour. */
  id: z.uuid().optional(),
  daysLabelEn: text(100).default(''),
  daysLabelMn: optionalText(100),
  titleEn: text(200).default(''),
  titleMn: optionalText(200),
  descriptionEn: text(5000).default(''),
  descriptionMn: optionalText(5000),
  placeEn: text(200).default(''),
  placeMn: optionalText(200),
  overnightEn: optionalText(200),
  overnightMn: optionalText(200),
  driveEn: optionalText(200),
  driveMn: optionalText(200),
  meals: z.array(z.enum(MEALS)).max(3).default([]),
  photoId: z.uuid().nullable().default(null),
  panoramaUrl: z
    .string()
    .trim()
    .max(4000)
    .nullable()
    .default(null)
    .transform((value, context) => {
      if (!value) return null;
      const url = panoramaEmbedUrl(value);
      if (!url) context.addIssue({ code: 'custom', message: 'Paste the Street View code from Google Maps: Share → Embed a map' });
      return url;
    }),
});

/**
 * The PUT /api/admin/tours/:id body: the whole editable document. English text may be empty while
 * drafting; publish checks completeness. Unknown keys are stripped.
 */
export const tourDocumentSchema = z.object({
  /** The `updatedAt` the editor loaded. A mismatch is 409 STALE_TOUR. */
  updatedAt: z.iso.datetime({ offset: true }),
  /** Only changeable while the tour has never been published (otherwise 422 SLUG_LOCKED). */
  slug: z.string().trim().min(1).max(120).regex(SLUG_PATTERN, 'Use lowercase letters, digits and hyphens'),
  region: z.enum(regionIds),
  days: z.number().int().min(1).max(60),
  seasons: z.array(z.enum(seasonIds)).max(seasonIds.length),
  difficulty: z.enum(['easy', 'moderate', 'challenging']).nullable(),
  maxGroup: z.number().int().min(1).max(1000).nullable(),
  nameEn: text(200).min(1, 'Required'),
  nameMn: optionalText(200),
  typeEn: text(200),
  typeMn: optionalText(200),
  timingEn: text(200),
  timingMn: optionalText(200),
  introductionEn: text(5000),
  introductionMn: optionalText(5000),
  priceFromCents: z.number().int().min(0).max(100_000_000).nullable(),
  inclusions: z.array(inclusionSchema).max(50),
  /** Omitted = unchanged, so older clients cannot clear it by accident. */
  featured: z.boolean().optional(),
  /** Ordered: the array index is the day's position. */
  itinerary: z.array(tourDayInputSchema).max(60),
});

const isoDate = z.iso.date();

export const departureCreateSchema = z.object({
  startDate: isoDate,
  capacity: z.number().int().min(1).max(1000),
  priceCents: z.number().int().min(0).max(100_000_000),
  noteEn: optionalText(500),
  noteMn: optionalText(500),
});

// Not `departureCreateSchema.partial()`: that keeps the notes' `default(null)`, so a patch without a note
// would clear it.
export const departureUpdateSchema = z
  .object({
    startDate: isoDate.optional(),
    capacity: z.number().int().min(1).max(1000).optional(),
    priceCents: z.number().int().min(0).max(100_000_000).optional(),
    noteEn: text(500).nullable().optional(),
    noteMn: text(500).nullable().optional(),
  })
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), {
    message: 'Nothing to update',
  });

export const photoCreateSchema = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2000),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  altEn: text(300).min(1, 'Required'),
  altMn: optionalText(300),
});

/** An uploaded clip and the poster frame the admin cut from it. */
export const tourVideoSchema = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2000),
  posterUrl: z.url({ protocol: /^https?$/ }).max(2000),
});

export const photoOrderSchema = z.object({ ids: z.array(z.uuid()).min(1).max(200) });

export const photoUpdateSchema = z
  .object({ altEn: text(300).min(1, 'Required').optional(), altMn: text(300).nullable().optional() })
  .refine((patch) => patch.altEn !== undefined || patch.altMn !== undefined, { message: 'Nothing to update' });

export type TourListQuery = z.infer<typeof tourListQuerySchema>;
export type TourCreateInput = z.infer<typeof tourCreateSchema>;
export type TourDayInput = z.infer<typeof tourDayInputSchema>;
export type TourDocumentInput = z.infer<typeof tourDocumentSchema>;
export type DepartureCreateInput = z.infer<typeof departureCreateSchema>;
export type DepartureUpdateInput = z.infer<typeof departureUpdateSchema>;
export type PhotoCreateInput = z.infer<typeof photoCreateSchema>;
export type PhotoUpdateInput = z.infer<typeof photoUpdateSchema>;
export type TourVideoInput = z.infer<typeof tourVideoSchema>;

// ---------------------------------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------------------------------

/** ASCII-folded kebab-case, at most 80 characters; "tour" when nothing is left (e.g. a Cyrillic-only name). */
export function slugify(value: string): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '');
  return slug || 'tour';
}

type TourText = Pick<
  Tour,
  'nameEn' | 'nameMn' | 'typeEn' | 'typeMn' | 'timingEn' | 'timingMn' | 'introductionEn' | 'introductionMn'
>;
type DayText = Pick<TourDay, 'titleEn' | 'titleMn' | 'descriptionEn' | 'descriptionMn'>;

const filled = (value: string | null | undefined) => Boolean(value && value.trim());
const percent = (values: (string | null | undefined)[]) =>
  Math.round((values.filter(filled).length * 100) / values.length);

/** Rule 11: share of name, type, timing, introduction and every day's title and description that is non-empty. */
export function completeness(tour: TourText, days: DayText[]): TourCompleteness {
  return {
    en: percent([
      tour.nameEn,
      tour.typeEn,
      tour.timingEn,
      tour.introductionEn,
      ...days.flatMap((day) => [day.titleEn, day.descriptionEn]),
    ]),
    mn: percent([
      tour.nameMn,
      tour.typeMn,
      tour.timingMn,
      tour.introductionMn,
      ...days.flatMap((day) => [day.titleMn, day.descriptionMn]),
    ]),
  };
}

type PublishInput = TourText &
  Pick<Tour, 'region' | 'days' | 'seasons'> & {
    photos: Pick<TourPhoto, 'altEn'>[];
    itineraryDays: Pick<TourDay, 'titleEn' | 'descriptionEn'>[];
  };

/** Rule 5: what stops a tour from being published, as dotted field path -> message. Empty = publishable. */
export function publishProblems(tour: PublishInput): Record<string, string> {
  const fields: Record<string, string> = {};
  const required = 'Required before publishing';
  for (const key of ['nameEn', 'typeEn', 'timingEn', 'introductionEn'] as const) {
    if (!filled(tour[key])) fields[key] = required;
  }
  if (!tour.region) fields.region = required;
  if (!(tour.days > 0)) fields.days = 'Must be at least 1';
  if (tour.seasons.length === 0) fields.seasons = 'Pick at least one season';
  if (tour.photos.length === 0) fields.photos = 'Add at least one photo';
  tour.photos.forEach((photo, index) => {
    if (!filled(photo.altEn)) fields[`photos.${index}.altEn`] = required;
  });
  if (tour.itineraryDays.length === 0) fields.itinerary = 'Add at least one day';
  tour.itineraryDays.forEach((day, index) => {
    if (!filled(day.titleEn)) fields[`itinerary.${index}.titleEn`] = required;
    if (!filled(day.descriptionEn)) fields[`itinerary.${index}.descriptionEn`] = required;
  });
  return fields;
}

// ---------------------------------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------------------------------

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const notFound = {
  TOUR_NOT_FOUND: 'Tour not found.',
  DEPARTURE_NOT_FOUND: 'Departure not found.',
  PHOTO_NOT_FOUND: 'Photo not found.',
} as const;

/** A malformed id can match no row; answer 404 instead of letting Postgres reject the uuid (500). */
function checkId(id: string, code: keyof typeof notFound): void {
  if (!UUID_PATTERN.test(id)) throw new AdminTourError(code, notFound[code]);
}

/** The Postgres SQLSTATE of an error, looking through Drizzle's cause chain. */
function pgCode(error: unknown): string | undefined {
  for (let current: unknown = error, depth = 0; current && depth < 5; depth++) {
    const code = typeof current === 'object' ? (current as { code?: unknown }).code : undefined;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const DIVISION_BY_ZERO = '22012';

/**
 * The next `updated_at`: at least 1 ms after the current value and truncated to milliseconds, so it always
 * differs from what an editor loaded and round-trips exactly through a JS Date.
 */
const bumpedUpdatedAt = sql`date_trunc('milliseconds', greatest(now(), ${tours.updatedAt} + interval '1 millisecond'))`;

type PgBatch = [BatchItem<'pg'>, ...BatchItem<'pg'>[]];

const isMeal = (value: string): value is Meal => (MEALS as readonly string[]).includes(value);

const toAdminPhoto = (photo: TourPhoto): AdminTourPhoto => ({
  id: photo.id,
  url: photo.url,
  width: photo.width,
  height: photo.height,
  altEn: photo.altEn,
  altMn: photo.altMn,
  position: photo.position,
});

const toAdminDeparture = (departure: Departure): AdminDeparture => ({
  id: departure.id,
  startDate: departure.startDate,
  capacity: departure.capacity,
  seatsTaken: departure.seatsTaken,
  seatsLeft: seatsLeft(departure.capacity, departure.seatsTaken),
  priceCents: departure.priceCents,
  noteEn: departure.noteEn,
  noteMn: departure.noteMn,
});

function toAdminTour(row: TourRow): AdminTour {
  const itinerary = [...row.itineraryDays].sort((a, b) => a.position - b.position);
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    region: row.region,
    days: row.days,
    seasons: row.seasons,
    difficulty: row.difficulty,
    maxGroup: row.maxGroup,
    nameEn: row.nameEn,
    nameMn: row.nameMn,
    typeEn: row.typeEn,
    typeMn: row.typeMn,
    timingEn: row.timingEn,
    timingMn: row.timingMn,
    introductionEn: row.introductionEn,
    introductionMn: row.introductionMn,
    priceFromCents: row.priceFromCents,
    inclusions: row.inclusions,
    featured: row.featured,
    video: row.video,
    slugLocked: row.publishedAt !== null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    completeness: completeness(row, itinerary),
    photos: [...row.photos].sort((a, b) => a.position - b.position).map(toAdminPhoto),
    itinerary: itinerary.map((day) => ({
      id: day.id,
      position: day.position,
      daysLabelEn: day.daysLabelEn,
      daysLabelMn: day.daysLabelMn,
      titleEn: day.titleEn,
      titleMn: day.titleMn,
      descriptionEn: day.descriptionEn,
      descriptionMn: day.descriptionMn,
      placeEn: day.placeEn,
      placeMn: day.placeMn,
      overnightEn: day.overnightEn,
      overnightMn: day.overnightMn,
      driveEn: day.driveEn,
      driveMn: day.driveMn,
      meals: day.meals.filter(isMeal),
      photoId: day.photoId,
      panoramaUrl: day.panoramaUrl,
    })),
    departures: [...row.departures].sort((a, b) => a.startDate.localeCompare(b.startDate)).map(toAdminDeparture),
  };
}

/** One relational query: the tour with photos, days and every departure (past ones included). */
function loadTour(id: string): Promise<TourRow | undefined> {
  return getDb().query.tours.findFirst({
    where: eq(tours.id, id),
    with: { photos: true, itineraryDays: true, departures: true },
  });
}

async function mustLoadTour(id: string): Promise<TourRow> {
  checkId(id, 'TOUR_NOT_FOUND');
  const row = await loadTour(id);
  if (!row) throw new AdminTourError('TOUR_NOT_FOUND', notFound.TOUR_NOT_FOUND);
  return row;
}

/** `base`, or the first free `base-2`, `base-3`… (one query; a race is caught by the unique index). */
async function freeSlug(base: string): Promise<string> {
  // `base` only holds [a-z0-9-], so it has no LIKE wildcards.
  const rows = await getDb().select({ slug: tours.slug }).from(tours).where(like(tours.slug, `${base}%`));
  const taken = new Set(rows.map((row) => row.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  }
}

/** Runs `insert(slug)` with a free slug, retrying when another request takes the same slug first. */
async function withFreeSlug<T>(base: string, insert: (slug: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = await freeSlug(base);
    try {
      return await insert(slug);
    } catch (error) {
      if (pgCode(error) !== UNIQUE_VIOLATION) throw error;
    }
  }
  throw new AdminTourError('SLUG_TAKEN', 'Could not find a free slug. Try again.', { slug: 'Already taken' });
}

const dayColumns = (day: TourDayInput, position: number) => ({
  position,
  daysLabelEn: day.daysLabelEn,
  daysLabelMn: day.daysLabelMn,
  titleEn: day.titleEn,
  titleMn: day.titleMn,
  descriptionEn: day.descriptionEn,
  descriptionMn: day.descriptionMn,
  placeEn: day.placeEn,
  placeMn: day.placeMn,
  overnightEn: day.overnightEn,
  overnightMn: day.overnightMn,
  driveEn: day.driveEn,
  driveMn: day.driveMn,
  meals: day.meals,
  photoId: day.photoId,
  panoramaUrl: day.panoramaUrl,
});

/** A statement that aborts the whole batch (division by zero) unless `condition` holds. */
const assertInBatch = (condition: SQL) =>
  getDb().execute(sql`select 1 / (case when ${condition} then 1 else 0 end) as ok`);

// ---------------------------------------------------------------------------------------------------
// Tours
// ---------------------------------------------------------------------------------------------------

/** Rule 1: the admin list, optionally filtered by status, ordered like the public catalogue. */
export async function listAdminTours(query: TourListQuery = {}): Promise<AdminTourListItem[]> {
  const rows = await getDb().query.tours.findMany({
    where: query.status ? eq(tours.status, query.status) : undefined,
    orderBy: [asc(tours.sortOrder), asc(tours.nameEn)],
    with: {
      photos: { columns: { url: true }, where: (photo, { eq }) => eq(photo.position, 0) },
      itineraryDays: { columns: { titleEn: true, titleMn: true, descriptionEn: true, descriptionMn: true } },
      departures: {
        columns: { startDate: true, priceCents: true },
        where: (departure, { gte, sql }) => gte(departure.startDate, sql`current_date`),
        orderBy: (departure, { asc }) => asc(departure.startDate),
      },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    status: row.status,
    nameEn: row.nameEn,
    region: row.region,
    days: row.days,
    priceFromCents: row.priceFromCents ?? minDeparturePriceCents(row.departures),
    coverUrl: row.photos[0]?.url ?? null,
    nextDepartureDate: row.departures[0]?.startDate ?? null,
    upcomingDepartureCount: row.departures.length,
    completeness: completeness(row, row.itineraryDays),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function getAdminTour(id: string): Promise<AdminTour> {
  return toAdminTour(await mustLoadTour(id));
}

/** Rule 2: a draft with a unique slug from `nameEn`. */
export async function createTour(input: TourCreateInput): Promise<AdminTour> {
  const id = await withFreeSlug(slugify(input.nameEn), async (slug) => {
    const [row] = await getDb()
      .insert(tours)
      .values({
        slug,
        status: 'draft',
        nameEn: input.nameEn,
        region: input.region,
        days: input.days,
        seasons: [],
        typeEn: '',
        timingEn: '',
        introductionEn: '',
        updatedAt: sql`date_trunc('milliseconds', now())`,
      })
      .returning({ id: tours.id });
    return row.id;
  });
  return getAdminTour(id);
}

/**
 * Rule 4: replaces the editable document in one batch.
 *
 * Neon HTTP has no interactive transactions, so the stale check runs inside the batch: the first statement
 * locks the tour row only if its `updated_at` still equals the loaded value, and divides by zero otherwise,
 * which rolls the whole batch back. A concurrent save blocks on that lock, then sees the new `updated_at`
 * and fails, so the second of two saves always gets 409 STALE_TOUR.
 */
export async function updateTour(id: string, input: TourDocumentInput): Promise<AdminTour> {
  const current = await mustLoadTour(id);
  const loaded = new Date(input.updatedAt);
  if (current.updatedAt.getTime() !== loaded.getTime()) throw new AdminTourError('STALE_TOUR', STALE_TOUR_MESSAGE);

  if (input.slug !== current.slug && current.publishedAt !== null) {
    throw new AdminTourError('SLUG_LOCKED', 'The slug cannot change once the tour has been published.', {
      slug: 'Locked after publishing',
    });
  }

  const dayIds = new Set(current.itineraryDays.map((day) => day.id));
  const photoIds = new Set(current.photos.map((photo) => photo.id));
  const seen = new Set<string>();
  const fields: Record<string, string> = {};
  input.itinerary.forEach((day, index) => {
    if (day.id !== undefined) {
      if (!dayIds.has(day.id) || seen.has(day.id)) fields[`itinerary.${index}.id`] = 'Not a day of this tour';
      seen.add(day.id);
    }
    if (day.photoId !== null && !photoIds.has(day.photoId)) {
      fields[`itinerary.${index}.photoId`] = 'Pick one of this tour’s photos';
    }
  });
  if (Object.keys(fields).length > 0) {
    throw new AdminTourError('VALIDATION_FAILED', 'Some itinerary days are not valid.', fields);
  }

  const db = getDb();
  const keptIds = [...seen];
  const statements: BatchItem<'pg'>[] = [
    db.execute(
      sql`select 1 / (select count(*)::int from (select ${tours.id} from ${tours} where ${tours.id} = ${id} and date_trunc('milliseconds', ${tours.updatedAt}) = ${loaded.toISOString()}::timestamptz for update) as locked) as ok`,
    ),
    db
      .update(tours)
      .set({
        slug: input.slug,
        region: input.region,
        days: input.days,
        seasons: input.seasons,
        difficulty: input.difficulty,
        maxGroup: input.maxGroup,
        nameEn: input.nameEn,
        nameMn: input.nameMn,
        typeEn: input.typeEn,
        typeMn: input.typeMn,
        timingEn: input.timingEn,
        timingMn: input.timingMn,
        introductionEn: input.introductionEn,
        introductionMn: input.introductionMn,
        priceFromCents: input.priceFromCents,
        inclusions: input.inclusions,
        ...(input.featured !== undefined && { featured: input.featured }),
        updatedAt: bumpedUpdatedAt,
      })
      .where(eq(tours.id, id)),
    db
      .delete(tourDays)
      .where(
        keptIds.length > 0
          ? and(eq(tourDays.tourId, id), notInArray(tourDays.id, keptIds))
          : eq(tourDays.tourId, id),
      ),
    // Two-step reorder (see ./catalog.ts): out of range first, then the final positions.
    db
      .update(tourDays)
      .set({ position: sql`${tourDays.position} + 1000` })
      .where(eq(tourDays.tourId, id)),
  ];
  const inserts = input.itinerary.flatMap((day, position) =>
    day.id === undefined ? [{ ...dayColumns(day, position), tourId: id }] : [],
  );
  input.itinerary.forEach((day, position) => {
    if (day.id !== undefined) {
      statements.push(
        db
          .update(tourDays)
          .set(dayColumns(day, position))
          .where(and(eq(tourDays.id, day.id), eq(tourDays.tourId, id))),
      );
    }
  });
  if (inserts.length > 0) statements.push(db.insert(tourDays).values(inserts));

  try {
    await db.batch(statements as PgBatch);
  } catch (error) {
    const latest = await loadTour(id);
    if (!latest) throw new AdminTourError('TOUR_NOT_FOUND', notFound.TOUR_NOT_FOUND);
    if (latest.updatedAt.getTime() !== loaded.getTime() || pgCode(error) === DIVISION_BY_ZERO) {
      throw new AdminTourError('STALE_TOUR', STALE_TOUR_MESSAGE);
    }
    if (pgCode(error) === UNIQUE_VIOLATION) {
      throw new AdminTourError('SLUG_TAKEN', 'Another tour already uses this slug.', { slug: 'Already taken' });
    }
    throw error;
  }
  return getAdminTour(id);
}

async function setStatus(id: string, status: TourStatus, publish = false): Promise<AdminTour> {
  checkId(id, 'TOUR_NOT_FOUND');
  const updated = await getDb()
    .update(tours)
    .set({
      status,
      updatedAt: bumpedUpdatedAt,
      ...(publish ? { publishedAt: sql`coalesce(${tours.publishedAt}, now())` } : {}),
    })
    .where(eq(tours.id, id))
    .returning({ id: tours.id });
  if (updated.length === 0) throw new AdminTourError('TOUR_NOT_FOUND', notFound.TOUR_NOT_FOUND);
  return getAdminTour(id);
}

/** Rule 5: 422 NOT_PUBLISHABLE with `fields` unless every publish requirement holds. */
export async function publishTour(id: string): Promise<AdminTour> {
  const row = await mustLoadTour(id);
  const problems = publishProblems({
    ...row,
    photos: [...row.photos].sort((a, b) => a.position - b.position),
    itineraryDays: [...row.itineraryDays].sort((a, b) => a.position - b.position),
  });
  if (Object.keys(problems).length > 0) {
    throw new AdminTourError('NOT_PUBLISHABLE', 'Fill in the missing fields before publishing.', problems);
  }
  return setStatus(id, 'published', true);
}

export function unpublishTour(id: string): Promise<AdminTour> {
  return setStatus(id, 'draft');
}

/** Rule 7: archiving is the only delete; it is idempotent. */
export function archiveTour(id: string): Promise<AdminTour> {
  return setStatus(id, 'archived');
}

export function restoreTour(id: string): Promise<AdminTour> {
  return setStatus(id, 'draft');
}

/** Rule 6: a draft copy with "(copy)", a new slug, the same photos and days, and no departures. One batch. */
export async function duplicateTour(id: string): Promise<AdminTour> {
  const source = await mustLoadTour(id);
  const name = `${source.nameEn} (copy)`;
  const photoIdMap = new Map(source.photos.map((photo) => [photo.id, randomUUID()]));
  const newId = randomUUID();
  const db = getDb();

  await withFreeSlug(slugify(`${source.nameEn} copy`), async (slug) => {
    const statements: BatchItem<'pg'>[] = [
      db.insert(tours).values({
        id: newId,
        slug,
        status: 'draft',
        region: source.region,
        days: source.days,
        seasons: source.seasons,
        difficulty: source.difficulty,
        maxGroup: source.maxGroup,
        nameEn: name,
        nameMn: source.nameMn ? `${source.nameMn} (хуулбар)` : null,
        typeEn: source.typeEn,
        typeMn: source.typeMn,
        timingEn: source.timingEn,
        timingMn: source.timingMn,
        introductionEn: source.introductionEn,
        introductionMn: source.introductionMn,
        priceFromCents: source.priceFromCents,
        inclusions: source.inclusions,
        // The copy shares the clip's blobs (like its photos) but stays off the home page until someone features it.
        featured: false,
        video: source.video,
        sortOrder: source.sortOrder,
        publishedAt: null,
        updatedAt: sql`date_trunc('milliseconds', now())`,
      }),
    ];
    if (source.photos.length > 0) {
      statements.push(
        db.insert(tourPhotos).values(
          source.photos.map((photo) => ({
            id: photoIdMap.get(photo.id),
            tourId: newId,
            url: photo.url,
            altEn: photo.altEn,
            altMn: photo.altMn,
            width: photo.width,
            height: photo.height,
            position: photo.position,
          })),
        ),
      );
    }
    if (source.itineraryDays.length > 0) {
      statements.push(
        db.insert(tourDays).values(
          source.itineraryDays.map((day) => ({
            tourId: newId,
            position: day.position,
            daysLabelEn: day.daysLabelEn,
            daysLabelMn: day.daysLabelMn,
            titleEn: day.titleEn,
            titleMn: day.titleMn,
            descriptionEn: day.descriptionEn,
            descriptionMn: day.descriptionMn,
            placeEn: day.placeEn,
            placeMn: day.placeMn,
            overnightEn: day.overnightEn,
            overnightMn: day.overnightMn,
            driveEn: day.driveEn,
            driveMn: day.driveMn,
            meals: day.meals,
            photoId: day.photoId ? (photoIdMap.get(day.photoId) ?? null) : null,
            panoramaUrl: day.panoramaUrl,
          })),
        ),
      );
    }
    await db.batch(statements as PgBatch);
  });
  return getAdminTour(newId);
}

// ---------------------------------------------------------------------------------------------------
// Departures (rule 8)
// ---------------------------------------------------------------------------------------------------

export async function createDeparture(tourId: string, input: DepartureCreateInput): Promise<AdminDeparture> {
  checkId(tourId, 'TOUR_NOT_FOUND');
  try {
    const [row] = await getDb()
      .insert(departures)
      .values({ tourId, ...input })
      .returning();
    return toAdminDeparture(row);
  } catch (error) {
    if (pgCode(error) === FOREIGN_KEY_VIOLATION) throw new AdminTourError('TOUR_NOT_FOUND', notFound.TOUR_NOT_FOUND);
    throw error;
  }
}

async function findDeparture(id: string): Promise<Departure> {
  const [row] = await getDb().select().from(departures).where(eq(departures.id, id));
  if (!row) throw new AdminTourError('DEPARTURE_NOT_FOUND', notFound.DEPARTURE_NOT_FOUND);
  return row;
}

/** Capacity may not drop below `seats_taken` (409 CAPACITY_BELOW_TAKEN); checked in the UPDATE itself. */
export async function updateDeparture(id: string, patch: DepartureUpdateInput): Promise<AdminDeparture> {
  checkId(id, 'DEPARTURE_NOT_FOUND');
  const condition =
    patch.capacity === undefined
      ? eq(departures.id, id)
      : and(eq(departures.id, id), sql`${departures.seatsTaken} <= ${patch.capacity}`);
  const [row] = await getDb()
    .update(departures)
    .set({
      ...(patch.startDate !== undefined && { startDate: patch.startDate }),
      ...(patch.capacity !== undefined && { capacity: patch.capacity }),
      ...(patch.priceCents !== undefined && { priceCents: patch.priceCents }),
      ...(patch.noteEn !== undefined && { noteEn: patch.noteEn }),
      ...(patch.noteMn !== undefined && { noteMn: patch.noteMn }),
    })
    .where(condition)
    .returning();
  if (row) return toAdminDeparture(row);

  const existing = await findDeparture(id);
  throw new AdminTourError('CAPACITY_BELOW_TAKEN', `${existing.seatsTaken} seats are already taken.`, {
    capacity: `Must be at least ${existing.seatsTaken}`,
  });
}

/** Bookings that still count on a departure: confirmed ones and requests staff have not closed yet. */
const activeBookingsOf = (departureId: string) => and(eq(bookings.departureId, departureId), ne(bookings.status, 'cancelled'));

/**
 * Deletes a departure nobody has booked (409 DEPARTURE_HAS_BOOKINGS otherwise). Every booking that is not
 * cancelled blocks it: the foreign key is ON DELETE SET NULL, so a delete would silently drop the requested
 * departure from an open request. `seats_taken` is checked too, for seats taken outside the bookings table.
 */
export async function deleteDeparture(id: string): Promise<void> {
  checkId(id, 'DEPARTURE_NOT_FOUND');
  const db = getDb();
  // The lock comes first, in its own statement: a booking being inserted holds a key-share lock on the departure,
  // so the DELETE after it runs on a snapshot that already sees that booking.
  const [, deleted] = await db.batch([
    db.select({ id: departures.id }).from(departures).where(eq(departures.id, id)).for('update'),
    db
      .delete(departures)
      .where(
        and(
          eq(departures.id, id),
          eq(departures.seatsTaken, 0),
          notExists(db.select({ id: bookings.id }).from(bookings).where(activeBookingsOf(id))),
        ),
      )
      .returning({ id: departures.id }),
  ]);
  if (deleted.length > 0) return;

  const existing = await findDeparture(id);
  const active = await db.$count(bookings, activeBookingsOf(id));
  throw new AdminTourError(
    'DEPARTURE_HAS_BOOKINGS',
    active > 0
      ? `This departure has ${active} open or confirmed ${active === 1 ? 'booking' : 'bookings'}, so it cannot be deleted. Cancel ${active === 1 ? 'it' : 'them'} first.`
      : `This departure has ${existing.seatsTaken} booked seats, so it cannot be deleted.`,
  );
}

// ---------------------------------------------------------------------------------------------------
// Photos (rule 9; the upload itself is T43)
// ---------------------------------------------------------------------------------------------------

/** Appends a photo after the current last one. */
export async function addPhoto(tourId: string, input: PhotoCreateInput): Promise<AdminTourPhoto> {
  checkId(tourId, 'TOUR_NOT_FOUND');
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const [row] = await getDb()
        .insert(tourPhotos)
        .values({
          tourId,
          ...input,
          position: sql`(select coalesce(max(${tourPhotos.position}) + 1, 0) from ${tourPhotos} where ${tourPhotos.tourId} = ${tourId})`,
        })
        .returning();
      return toAdminPhoto(row);
    } catch (error) {
      const code = pgCode(error);
      if (code === FOREIGN_KEY_VIOLATION) throw new AdminTourError('TOUR_NOT_FOUND', notFound.TOUR_NOT_FOUND);
      if (code !== UNIQUE_VIOLATION) throw error;
    }
  }
  throw new Error('Could not append the photo after 3 attempts (position collisions).');
}

async function listPhotos(tourId: string): Promise<TourPhoto[]> {
  return getDb().select().from(tourPhotos).where(eq(tourPhotos.tourId, tourId)).orderBy(asc(tourPhotos.position));
}

/** `ids` must be exactly this tour's photos; the first becomes the cover. Returns the photos in order. */
export async function reorderPhotos(tourId: string, ids: string[]): Promise<AdminTourPhoto[]> {
  const tour = await mustLoadTour(tourId);
  const current = new Set(tour.photos.map((photo) => photo.id));
  const sameSet = ids.length === current.size && new Set(ids).size === ids.length && ids.every((id) => current.has(id));
  const mismatch = () =>
    new AdminTourError('VALIDATION_FAILED', 'Send every photo of this tour exactly once.', {
      ids: 'Must list every photo of this tour exactly once',
    });
  if (!sameSet) throw mismatch();

  const db = getDb();
  const statements: BatchItem<'pg'>[] = [
    // A photo added or deleted since the read would be lost or misplaced: abort instead.
    assertInBatch(
      sql`(select count(*) from ${tourPhotos} where ${tourPhotos.tourId} = ${tourId}) = ${ids.length}`,
    ),
    db
      .update(tourPhotos)
      .set({ position: sql`${tourPhotos.position} + 1000` })
      .where(eq(tourPhotos.tourId, tourId)),
    ...ids.map((id, position) =>
      db
        .update(tourPhotos)
        .set({ position })
        .where(and(eq(tourPhotos.id, id), eq(tourPhotos.tourId, tourId))),
    ),
  ];
  try {
    await db.batch(statements as PgBatch);
  } catch (error) {
    if (pgCode(error) === DIVISION_BY_ZERO) throw mismatch();
    throw error;
  }
  return (await listPhotos(tourId)).map(toAdminPhoto);
}

export async function updatePhoto(id: string, patch: PhotoUpdateInput): Promise<AdminTourPhoto> {
  checkId(id, 'PHOTO_NOT_FOUND');
  const [row] = await getDb()
    .update(tourPhotos)
    .set({
      ...(patch.altEn !== undefined && { altEn: patch.altEn }),
      ...(patch.altMn !== undefined && { altMn: patch.altMn }),
    })
    .where(eq(tourPhotos.id, id))
    .returning();
  if (!row) throw new AdminTourError('PHOTO_NOT_FOUND', notFound.PHOTO_NOT_FOUND);
  return toAdminPhoto(row);
}

/**
 * Deletes the photo row and closes the position gap. Days that showed it fall back to no photo (FK set null).
 * Returns the URL so the caller can delete the blob.
 */
export async function deletePhoto(id: string): Promise<{ url: string }> {
  checkId(id, 'PHOTO_NOT_FOUND');
  const db = getDb();
  const [photo] = await db.select().from(tourPhotos).where(eq(tourPhotos.id, id));
  if (!photo) throw new AdminTourError('PHOTO_NOT_FOUND', notFound.PHOTO_NOT_FOUND);
  const later = and(eq(tourPhotos.tourId, photo.tourId), gt(tourPhotos.position, photo.position));
  await db.batch([
    db.delete(tourPhotos).where(eq(tourPhotos.id, id)),
    db
      .update(tourPhotos)
      .set({ position: sql`${tourPhotos.position} + 1000` })
      .where(later),
    db
      .update(tourPhotos)
      .set({ position: sql`${tourPhotos.position} - 1001` })
      .where(and(eq(tourPhotos.tourId, photo.tourId), gte(tourPhotos.position, 1000))),
  ]);
  return { url: photo.url };
}

// ---------------------------------------------------------------------------------------------------
// Video (the upload itself goes straight to Vercel Blob, like photos)
// ---------------------------------------------------------------------------------------------------

/**
 * Sets or replaces the tour's clip and returns it with the one it replaced, so the caller can delete the old blobs.
 * Leaves `updated_at` as it is: like a photo change, this must not make an open editor's draft stale.
 */
export async function setTourVideo(
  tourId: string,
  input: TourVideoInput,
): Promise<{ video: TourVideoDTO; previous: TourVideoDTO | null }> {
  checkId(tourId, 'TOUR_NOT_FOUND');
  const db = getDb();
  const [current] = await db.select({ video: tours.video }).from(tours).where(eq(tours.id, tourId));
  if (!current) throw new AdminTourError('TOUR_NOT_FOUND', notFound.TOUR_NOT_FOUND);
  const video: TourVideoDTO = { url: input.url, posterUrl: input.posterUrl };
  const updated = await db
    .update(tours)
    .set({ video, updatedAt: sql`${tours.updatedAt}` })
    .where(eq(tours.id, tourId))
    .returning({ id: tours.id });
  if (updated.length === 0) throw new AdminTourError('TOUR_NOT_FOUND', notFound.TOUR_NOT_FOUND);
  return { video, previous: current.video };
}

/** Removes the tour's clip and returns the one it had (null when there was none). Leaves `updated_at` as it is. */
export async function clearTourVideo(tourId: string): Promise<TourVideoDTO | null> {
  checkId(tourId, 'TOUR_NOT_FOUND');
  const db = getDb();
  const [current] = await db.select({ video: tours.video }).from(tours).where(eq(tours.id, tourId));
  if (!current) throw new AdminTourError('TOUR_NOT_FOUND', notFound.TOUR_NOT_FOUND);
  if (current.video) {
    await db
      .update(tours)
      .set({ video: null, updatedAt: sql`${tours.updatedAt}` })
      .where(eq(tours.id, tourId));
  }
  return current.video;
}

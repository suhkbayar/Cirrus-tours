import { and, asc, eq, inArray } from 'drizzle-orm';
import { getDb } from './client.js';
import {
  gearItems,
  tours,
  type Departure,
  type GearItem,
  type Tour,
  type TourDay,
  type TourPhoto,
} from './schema/index.js';
import {
  MEALS,
  type DepartureDTO,
  type GearItemDTO,
  type ItineraryStopDTO,
  type Meal,
  type PhotoDTO,
  type RegionId,
  type SeasonId,
  type TourDTO,
} from './types.js';

/*
 * Reordering tour photos (and days)
 * ---------------------------------
 * `tour_photos (tour_id, position)` has a plain unique index, not a deferrable constraint, because
 * Drizzle cannot express the latter. Swapping or shifting positions with one UPDATE can therefore hit
 * the index halfway. Reorder in two steps, inside one `db.batch([...])`:
 *   1. move every affected row out of range:  set position = position + 1000
 *   2. set each row's final position (0 is the cover).
 * `tour_days (tour_id, position)` is the same.
 *
 * Upcoming departures use `current_date`, the database session date. Neon sessions run in UTC, so a
 * departure is listed while start_date >= today's UTC date, which includes its departure day.
 */

/** A tour row with its relations loaded, as returned by the catalog queries. */
export type TourRow = Tour & {
  photos: TourPhoto[];
  itineraryDays: TourDay[];
  departures: Departure[];
};

/** Seats still open on a departure; never negative. */
export function seatsLeft(capacity: number, seatsTaken: number): number {
  return Math.max(0, capacity - seatsTaken);
}

const toPhotoDTO = (photo: Pick<TourPhoto, 'url' | 'altEn'>): PhotoDTO => ({ url: photo.url, alt: photo.altEn });

const isMeal = (value: string): value is Meal => (MEALS as readonly string[]).includes(value);

export function toDepartureDTO(departure: Departure): DepartureDTO {
  return {
    id: departure.id,
    startDate: departure.startDate,
    capacity: departure.capacity,
    seatsTaken: departure.seatsTaken,
    seatsLeft: seatsLeft(departure.capacity, departure.seatsTaken),
    priceCents: departure.priceCents,
    note: departure.noteEn,
  };
}

/** Maps a tour row with photos, days and departures to the English DTO. Sorts photos and days by position. */
export function toTourDTO(row: TourRow): TourDTO {
  const photos = [...row.photos].sort((a, b) => a.position - b.position);
  const photoById = new Map(photos.map((photo) => [photo.id, photo]));

  const itinerary = [...row.itineraryDays]
    .sort((a, b) => a.position - b.position)
    .map((day): ItineraryStopDTO => {
      const photo = day.photoId ? photoById.get(day.photoId) : undefined;
      return {
        days: day.daysLabelEn,
        title: day.titleEn,
        description: day.descriptionEn,
        place: day.placeEn,
        photo: photo ? toPhotoDTO(photo) : null,
        overnight: day.overnightEn,
        drive: day.driveEn,
        meals: day.meals.filter(isMeal),
      };
    });

  const departures = [...row.departures]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map(toDepartureDTO);

  return {
    id: row.slug,
    name: row.nameEn,
    region: row.region,
    days: row.days,
    seasons: row.seasons,
    timing: row.timingEn,
    type: row.typeEn,
    introduction: row.introductionEn,
    photo: photos[0] ? toPhotoDTO(photos[0]) : null,
    photos: photos.map(toPhotoDTO),
    itinerary,
    difficulty: row.difficulty,
    maxGroup: row.maxGroup,
    priceFromCents: row.priceFromCents,
    inclusions: row.inclusions,
    departures,
  };
}

/** Maps a gear row to the English DTO. Null columns and false flags are omitted, like the old static data. */
export function toGearDTO(row: GearItem): GearItemDTO {
  const dto: GearItemDTO = {
    id: row.id,
    name: row.nameEn,
    why: row.whyEn,
    priceCents: row.priceCents,
    photoUrl: row.photoUrl,
    active: row.active,
  };
  if (row.merch) dto.merch = true;
  if (row.essential) dto.essential = true;
  if (row.regions) dto.regions = row.regions as RegionId[];
  if (row.seasons) dto.seasons = row.seasons as SeasonId[];
  if (row.interests) dto.interests = row.interests;
  return dto;
}

// One relational query: Drizzle builds a single SQL statement with the photos, days and departures
// as nested JSON, so a list is 1 round trip.
function findTours(slug?: string) {
  return getDb().query.tours.findMany({
    where: slug
      ? and(eq(tours.status, 'published'), eq(tours.slug, slug))
      : eq(tours.status, 'published'),
    orderBy: [asc(tours.sortOrder), asc(tours.nameEn)],
    with: {
      photos: { orderBy: (photo, { asc }) => asc(photo.position) },
      itineraryDays: { orderBy: (day, { asc }) => asc(day.position) },
      departures: {
        where: (departure, { gte, sql }) => gte(departure.startDate, sql`current_date`),
        orderBy: (departure, { asc }) => asc(departure.startDate),
      },
    },
  });
}

/** Published tours with photos, days and upcoming departures, ordered by sort_order then name. */
export async function listPublishedTours(): Promise<TourDTO[]> {
  return (await findTours()).map(toTourDTO);
}

export async function getPublishedTourBySlug(slug: string): Promise<TourDTO | undefined> {
  const [row] = await findTours(slug);
  return row ? toTourDTO(row) : undefined;
}

/** Active gear only, ordered by sort_order then name. */
export async function listActiveGear(): Promise<GearItemDTO[]> {
  const rows = await getDb()
    .select()
    .from(gearItems)
    .where(eq(gearItems.active, true))
    .orderBy(asc(gearItems.sortOrder), asc(gearItems.nameEn));
  return rows.map(toGearDTO);
}

/** Gear by id, active and inactive, so callers can tell "unavailable" (`active: false`) from "unknown" (absent). */
export async function getGearByIds(ids: string[]): Promise<GearItemDTO[]> {
  if (ids.length === 0) return [];
  const rows = await getDb().select().from(gearItems).where(inArray(gearItems.id, ids));
  return rows.map(toGearDTO);
}

import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { getDb } from '../client.js';
import {
  gearItems,
  tourDays,
  tourPhotos,
  tours,
  type NewGearItem,
  type NewTour,
  type NewTourDay,
  type NewTourPhoto,
} from '../schema/index.js';
import type { TourVideoDTO } from '../types.js';
import { catalogGear, catalogTours, type CatalogTourSnapshot } from './catalog-data.js';

export type SeedTableSummary = {
  inserted: number;
  skipped: number;
};

export type SeedSummary = {
  tours: SeedTableSummary;
  tourPhotos: SeedTableSummary;
  tourDays: SeedTableSummary;
  gearItems: SeedTableSummary;
};

const emptySummary = (): SeedSummary => ({
  tours: { inserted: 0, skipped: 0 },
  tourPhotos: { inserted: 0, skipped: 0 },
  tourDays: { inserted: 0, skipped: 0 },
  gearItems: { inserted: 0, skipped: 0 },
});

const photoUrl = (file: string) => `/photos/${file}.webp`;

/** The home page carousel tours and their clips in apps/web/public/tour-videos (migration 0007 sets the same). */
const featuredClips: Record<string, string> = {
  'gobi-desert-odyssey': 'gobi',
  'altai-eagle-country': 'altai',
  'khuvsgul-lake-escape': 'khuvsgul',
  'khuvsgul-ice-caves': 'ice',
};

function seedVideo(slug: string): TourVideoDTO | null {
  const name = featuredClips[slug];
  if (!name) return null;
  const base = `/tour-videos/${name}`;
  return { url: `${base}.mp4`, smallUrl: `${base}-small.mp4`, posterUrl: `${base}.jpg`, posterSmallUrl: `${base}-small.jpg` };
}

/** Exported for tests: the tour row the seed inserts. */
export function tourValue(tour: CatalogTourSnapshot, sortOrder: number, publishedAt: Date): Omit<NewTour, 'id'> {
  return {
    slug: tour.id,
    status: 'published',
    region: tour.region,
    days: tour.days,
    seasons: [...tour.seasons],
    difficulty: null,
    maxGroup: null,
    nameEn: tour.name,
    nameMn: null,
    typeEn: tour.type,
    typeMn: null,
    timingEn: tour.timing,
    timingMn: null,
    introductionEn: tour.introduction,
    introductionMn: null,
    priceFromCents: null,
    inclusions: [],
    featured: tour.id in featuredClips,
    video: seedVideo(tour.id),
    sortOrder,
    publishedAt,
  };
}

/** Exported for tests: the photo and day rows the seed inserts for one tour. */
export function tourRelations(tour: CatalogTourSnapshot, tourId: string) {
  const photosByFile = new Map<string, NewTourPhoto>();

  const addPhoto = (photo: CatalogTourSnapshot['photo']) => {
    if (!photosByFile.has(photo.file)) {
      photosByFile.set(photo.file, {
        id: randomUUID(),
        tourId,
        url: photoUrl(photo.file),
        altEn: photo.alt,
        altMn: null,
        width: null,
        height: null,
        position: photosByFile.size,
      });
    }
  };

  addPhoto(tour.photo);
  for (const stop of tour.itinerary) addPhoto(stop.photo);

  const photos = [...photosByFile.values()];
  const days: NewTourDay[] = tour.itinerary.map((stop, position) => {
    const photo = photosByFile.get(stop.photo.file);
    if (!photo?.id) throw new Error(`Missing itinerary photo ${stop.photo.file} for tour ${tour.id}.`);

    return {
      id: randomUUID(),
      tourId,
      position,
      daysLabelEn: stop.days,
      daysLabelMn: null,
      titleEn: stop.title,
      titleMn: null,
      descriptionEn: stop.description,
      descriptionMn: null,
      placeEn: stop.place,
      placeMn: null,
      overnightEn: null,
      overnightMn: null,
      driveEn: null,
      driveMn: null,
      meals: [],
      photoId: photo.id,
      panoramaUrl: null,
    };
  });

  return { photos, days };
}

function gearValue(item: (typeof catalogGear)[number], sortOrder: number): Omit<NewGearItem, 'id'> {
  return {
    nameEn: item.name,
    nameMn: null,
    whyEn: item.why,
    whyMn: null,
    priceCents: item.priceCents,
    photoUrl: `/gear/${item.id}.webp`,
    merch: item.merch ?? false,
    essential: item.essential ?? false,
    regions: item.regions ? [...item.regions] : null,
    seasons: item.seasons ? [...item.seasons] : null,
    interests: item.interests ? [...item.interests] : null,
    active: true,
    sortOrder,
  };
}

export async function seedCatalog({ force = false }: { force?: boolean } = {}): Promise<SeedSummary> {
  const db = getDb();
  const summary = emptySummary();
  const existingTours = await db
    .select({ id: tours.id, slug: tours.slug })
    .from(tours)
    .where(
      inArray(
        tours.slug,
        catalogTours.map((tour) => tour.id),
      ),
    );
  const tourBySlug = new Map(existingTours.map((tour) => [tour.slug, tour]));

  for (const [sortOrder, tour] of catalogTours.entries()) {
    const existing = tourBySlug.get(tour.id);
    const tourId = existing?.id ?? randomUUID();
    const relations = tourRelations(tour, tourId);

    if (existing && !force) {
      summary.tours.skipped += 1;
      summary.tourPhotos.skipped += relations.photos.length;
      summary.tourDays.skipped += relations.days.length;
      continue;
    }

    const value = tourValue(tour, sortOrder, new Date());
    if (existing) {
      await db.batch([
        db.update(tours).set(value).where(eq(tours.id, tourId)),
        db.delete(tourDays).where(eq(tourDays.tourId, tourId)),
        db.delete(tourPhotos).where(eq(tourPhotos.tourId, tourId)),
        db.insert(tourPhotos).values(relations.photos),
        db.insert(tourDays).values(relations.days),
      ]);
    } else {
      await db.batch([
        db.insert(tours).values({ ...value, id: tourId }),
        db.insert(tourPhotos).values(relations.photos),
        db.insert(tourDays).values(relations.days),
      ]);
      summary.tours.inserted += 1;
      summary.tourPhotos.inserted += relations.photos.length;
      summary.tourDays.inserted += relations.days.length;
    }
  }

  const existingGear = await db
    .select({ id: gearItems.id })
    .from(gearItems)
    .where(
      inArray(
        gearItems.id,
        catalogGear.map((item) => item.id),
      ),
    );
  const existingGearIds = new Set(existingGear.map((item) => item.id));
  const missingGear: NewGearItem[] = [];

  for (const [sortOrder, item] of catalogGear.entries()) {
    const value = gearValue(item, sortOrder);
    if (existingGearIds.has(item.id)) {
      if (force) {
        await db.update(gearItems).set(value).where(eq(gearItems.id, item.id));
      } else {
        summary.gearItems.skipped += 1;
      }
    } else {
      missingGear.push({ ...value, id: item.id });
    }
  }

  if (missingGear.length > 0) {
    const inserted = await db.insert(gearItems).values(missingGear).onConflictDoNothing().returning({ id: gearItems.id });
    summary.gearItems.inserted += inserted.length;
    summary.gearItems.skipped += missingGear.length - inserted.length;
  }

  return summary;
}

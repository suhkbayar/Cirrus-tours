import { inArray } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { listActiveGear } from '../catalog.js';
import { getDb } from '../client.js';
import { tours } from '../schema/index.js';
import { describeDb } from '../test/db.js';
import { catalogGear, catalogTours, type CatalogTourSnapshot } from './catalog-data.js';
import { seedCatalog, tourRelations, tourValue } from './catalog.js';

function expectedPhotos(tour: CatalogTourSnapshot) {
  const photos = new Map<string, { url: string; alt: string }>();
  for (const photo of [tour.photo, ...tour.itinerary.map((stop) => stop.photo)]) {
    if (!photos.has(photo.file)) {
      photos.set(photo.file, { url: `/photos/${photo.file}.webp`, alt: photo.alt });
    }
  }
  return [...photos.values()];
}

const expectedPhotoCount = catalogTours.reduce((count, tour) => count + expectedPhotos(tour).length, 0);
const expectedDayCount = catalogTours.reduce((count, tour) => count + tour.itinerary.length, 0);

describe('catalog seed rows', () => {
  it.each(catalogTours.map((tour, index) => [tour.id, tour, index] as const))(
    'builds %s with its content, photos and days',
    (_slug, tour, sortOrder) => {
      const value = tourValue(tour, sortOrder, new Date(0));
      const { photos, days } = tourRelations(tour, 'tour-id');

      expect(value).toMatchObject({
        slug: tour.id,
        status: 'published',
        nameEn: tour.name,
        days: tour.days,
        seasons: [...tour.seasons],
        sortOrder,
      });
      expect(photos.map(({ url, altEn, position, tourId }) => ({ url, alt: altEn, position, tourId }))).toEqual(
        expectedPhotos(tour).map((photo, position) => ({ ...photo, position, tourId: 'tour-id' })),
      );
      // The cover is the first photo.
      expect(photos[0]?.url).toBe(`/photos/${tour.photo.file}.webp`);

      const photoUrlById = new Map(photos.map((photo) => [photo.id, photo.url]));
      expect(
        days.map((day) => ({
          position: day.position,
          days: day.daysLabelEn,
          title: day.titleEn,
          description: day.descriptionEn,
          place: day.placeEn,
          photo: photoUrlById.get(day.photoId!),
          overnight: day.overnightEn,
          drive: day.driveEn,
          meals: day.meals,
        })),
      ).toEqual(
        tour.itinerary.map((stop, position) => ({
          position,
          days: stop.days,
          title: stop.title,
          description: stop.description,
          place: stop.place,
          photo: `/photos/${stop.photo.file}.webp`,
          overnight: null,
          drive: null,
          meals: [],
        })),
      );
    },
  );
});

describeDb('catalog seed', () => {
  beforeAll(async () => {
    await seedCatalog();
  });

  // The seed never overwrites existing rows, so on a shared database the content may since have been edited
  // in the admin. Content is checked without a database below; here only presence is checked.
  it('has a row for each of the six static tours', async () => {
    const rows = await getDb()
      .select({ slug: tours.slug })
      .from(tours)
      .where(inArray(tours.slug, catalogTours.map((tour) => tour.id)));

    expect(rows.map((row) => row.slug).sort()).toEqual(catalogTours.map((tour) => tour.id).sort());
  });

  it('seeds the 17 static gear ids with their prices', async () => {
    const seededIds = new Set(catalogGear.map((item) => item.id));
    const actual = (await listActiveGear())
      .filter((item) => seededIds.has(item.id))
      .map(({ id, priceCents }) => ({ id, priceCents }));
    const expected = catalogGear.map(({ id, priceCents }) => ({ id, priceCents }));

    expect(actual).toEqual(expected);
  });

  it('does not insert anything on a second run', async () => {
    const summary = await seedCatalog();

    expect(summary).toEqual({
      tours: { inserted: 0, skipped: catalogTours.length },
      tourPhotos: { inserted: 0, skipped: expectedPhotoCount },
      tourDays: { inserted: 0, skipped: expectedDayCount },
      gearItems: { inserted: 0, skipped: catalogGear.length },
    });
  });
});

import { beforeAll, expect, it } from 'vitest';
import { listActiveGear, listPublishedTours } from '../catalog.js';
import { describeDb } from '../test/db.js';
import { catalogGear, catalogTours, type CatalogTourSnapshot } from './catalog-data.js';
import { seedCatalog } from './catalog.js';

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

describeDb('catalog seed', () => {
  beforeAll(async () => {
    await seedCatalog();
  });

  it('seeds the six static tours with their content and photos', async () => {
    const seededIds = new Set(catalogTours.map((tour) => tour.id));
    const actual = (await listPublishedTours())
      .filter((tour) => seededIds.has(tour.id))
      .map((tour) => ({
        id: tour.id,
        name: tour.name,
        days: tour.days,
        seasons: tour.seasons,
        photo: tour.photo,
        photos: tour.photos,
        itinerary: tour.itinerary,
      }));
    const expected = catalogTours.map((tour) => ({
      id: tour.id,
      name: tour.name,
      days: tour.days,
      seasons: tour.seasons,
      photo: { url: `/photos/${tour.photo.file}.webp`, alt: tour.photo.alt },
      photos: expectedPhotos(tour),
      itinerary: tour.itinerary.map((stop) => ({
        days: stop.days,
        title: stop.title,
        description: stop.description,
        place: stop.place,
        photo: { url: `/photos/${stop.photo.file}.webp`, alt: stop.photo.alt },
        overnight: null,
        drive: null,
        meals: [],
      })),
    }));

    expect(actual).toEqual(expected);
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

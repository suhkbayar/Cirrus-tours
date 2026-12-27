import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getGearByIds,
  getPublishedTourBySlug,
  listActiveGear,
  listPublishedTours,
  seatsLeft,
  toGearDTO,
  toTourDTO,
  type TourRow,
} from './catalog.js';
import { getDb } from './client.js';
import { departures, gearItems, season, tourPhotos, tourDays, tourRegion, tours, type GearItem } from './schema/index.js';
import { describeDb } from './test/db.js';
import { INTERESTS, MEALS, REGIONS, SEASONS } from './types.js';

const now = new Date('2026-11-28T00:00:00Z');

function tourRow(overrides: Partial<TourRow> = {}): TourRow {
  return {
    id: 'tour-1',
    slug: 'sample-tour',
    status: 'published',
    region: 'gobi',
    days: 3,
    seasons: ['summer'],
    difficulty: null,
    maxGroup: null,
    nameEn: 'Sample',
    nameMn: 'Жишээ',
    typeEn: 'Desert',
    typeMn: null,
    timingEn: 'Summer',
    timingMn: null,
    introductionEn: 'Intro',
    introductionMn: null,
    priceFromCents: null,
    inclusions: [],
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
    photos: [],
    itineraryDays: [],
    departures: [],
    ...overrides,
  } as TourRow;
}

function gearRow(overrides: Partial<GearItem> = {}): GearItem {
  return {
    id: 'sample-gear',
    nameEn: 'Sample gear',
    nameMn: null,
    whyEn: 'Because.',
    whyMn: null,
    priceCents: 500,
    photoUrl: '/gear/sample-gear.webp',
    merch: false,
    essential: false,
    regions: null,
    seasons: null,
    interests: null,
    active: true,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('catalog constants', () => {
  it('match the database enums', () => {
    expect(REGIONS.map((region) => region.id)).toEqual(tourRegion.enumValues);
    expect(SEASONS.map((entry) => entry.id)).toEqual(season.enumValues);
  });

  it('list the planner interests and meals', () => {
    expect(INTERESTS).toHaveLength(10);
    expect(MEALS).toEqual(['breakfast', 'lunch', 'dinner']);
  });
});

describe('seatsLeft', () => {
  it('is capacity minus seats taken', () => {
    expect(seatsLeft(12, 5)).toBe(7);
    expect(seatsLeft(12, 0)).toBe(12);
    expect(seatsLeft(12, 12)).toBe(0);
  });

  it('never goes below zero', () => {
    expect(seatsLeft(4, 6)).toBe(0);
  });
});

describe('toTourDTO', () => {
  it('has a null rating by default and carries a given rating', () => {
    expect(toTourDTO(tourRow()).rating).toBeNull();
    expect(toTourDTO(tourRow(), { average: 4.3, count: 4 }).rating).toEqual({ average: 4.3, count: 4 });
  });

  it('uses the English columns and the slug as id', () => {
    const dto = toTourDTO(tourRow());
    expect(dto).toMatchObject({
      id: 'sample-tour',
      name: 'Sample',
      type: 'Desert',
      timing: 'Summer',
      introduction: 'Intro',
      region: 'gobi',
      days: 3,
      seasons: ['summer'],
      difficulty: null,
      maxGroup: null,
      priceFromCents: null,
      inclusions: [],
    });
  });

  it('takes the cover from position 0 and sorts photos by position', () => {
    const dto = toTourDTO(
      tourRow({
        photos: [
          { id: 'p2', tourId: 'tour-1', url: '/photos/b.webp', altEn: 'B', altMn: null, width: null, height: null, position: 1 },
          { id: 'p1', tourId: 'tour-1', url: '/photos/a.webp', altEn: 'A', altMn: null, width: null, height: null, position: 0 },
        ],
      }),
    );
    expect(dto.photo).toEqual({ url: '/photos/a.webp', alt: 'A' });
    expect(dto.photos).toEqual([
      { url: '/photos/a.webp', alt: 'A' },
      { url: '/photos/b.webp', alt: 'B' },
    ]);
  });

  it('has a null cover when the tour has no photos', () => {
    expect(toTourDTO(tourRow()).photo).toBeNull();
  });

  it('maps days in order, linked to their photo, with null and meals handled', () => {
    const photos = [
      { id: 'p1', tourId: 'tour-1', url: '/photos/a.webp', altEn: 'A', altMn: null, width: null, height: null, position: 0 },
    ];
    const day = {
      id: 'd',
      tourId: 'tour-1',
      daysLabelEn: 'Days 1–2',
      daysLabelMn: null,
      titleEn: 'Title',
      titleMn: null,
      descriptionEn: 'Description',
      descriptionMn: null,
      placeEn: 'Place',
      placeMn: null,
      overnightEn: null,
      overnightMn: null,
      driveEn: null,
      driveMn: null,
      meals: [] as string[],
      photoId: null as string | null,
      panoramaUrl: null as string | null,
    };
    const dto = toTourDTO(
      tourRow({
        photos,
        itineraryDays: [
          { ...day, id: 'd2', position: 1, daysLabelEn: 'Day 3', meals: ['dinner', 'bogus'], photoId: 'missing' },
          { ...day, id: 'd1', position: 0, photoId: 'p1', overnightEn: 'Ger camp', driveEn: '300 km', meals: ['breakfast'], panoramaUrl: 'https://www.google.com/maps/embed?pb=x' },
        ],
      }),
    );
    expect(dto.itinerary).toEqual([
      {
        days: 'Days 1–2',
        title: 'Title',
        description: 'Description',
        place: 'Place',
        photo: { url: '/photos/a.webp', alt: 'A' },
        overnight: 'Ger camp',
        drive: '300 km',
        meals: ['breakfast'],
        panoramaUrl: 'https://www.google.com/maps/embed?pb=x',
      },
      {
        days: 'Day 3',
        title: 'Title',
        description: 'Description',
        place: 'Place',
        photo: null,
        overnight: null,
        drive: null,
        meals: ['dinner'],
        panoramaUrl: null,
      },
    ]);
  });

  it('sorts departures by date and computes seatsLeft', () => {
    const base = { tourId: 'tour-1', priceCents: 100000, noteEn: null, noteMn: null, createdAt: now, updatedAt: now };
    const dto = toTourDTO(
      tourRow({
        departures: [
          { ...base, id: 'b', startDate: '2027-07-01', capacity: 10, seatsTaken: 10, noteEn: 'Full' },
          { ...base, id: 'a', startDate: '2027-06-01', capacity: 8, seatsTaken: 3 },
        ],
      }),
    );
    expect(dto.departures).toEqual([
      { id: 'a', startDate: '2027-06-01', capacity: 8, seatsTaken: 3, seatsLeft: 5, priceCents: 100000, note: null },
      { id: 'b', startDate: '2027-07-01', capacity: 10, seatsTaken: 10, seatsLeft: 0, priceCents: 100000, note: 'Full' },
    ]);
  });
});

describe('toGearDTO', () => {
  it('omits null tags and false flags', () => {
    expect(toGearDTO(gearRow())).toEqual({
      id: 'sample-gear',
      name: 'Sample gear',
      why: 'Because.',
      priceCents: 500,
      photoUrl: '/gear/sample-gear.webp',
      active: true,
    });
  });

  it('keeps flags and tags that are set', () => {
    expect(
      toGearDTO(
        gearRow({ merch: true, essential: true, regions: ['gobi'], seasons: ['winter'], interests: ['Hiking'], active: false }),
      ),
    ).toEqual({
      id: 'sample-gear',
      name: 'Sample gear',
      why: 'Because.',
      priceCents: 500,
      photoUrl: '/gear/sample-gear.webp',
      active: false,
      merch: true,
      essential: true,
      regions: ['gobi'],
      seasons: ['winter'],
      interests: ['Hiking'],
    });
  });
});

describeDb('catalog queries', () => {
  const tourIds: string[] = [];
  const gearIds: string[] = [];

  afterEach(async () => {
    const db = getDb();
    // Cascade removes photos, days and departures.
    if (tourIds.length) await db.delete(tours).where(inArray(tours.id, tourIds));
    if (gearIds.length) await db.delete(gearItems).where(inArray(gearItems.id, gearIds));
    tourIds.length = 0;
    gearIds.length = 0;
  });

  async function insertTour(status: 'draft' | 'published' | 'archived', sortOrder = 0, nameEn = 'T10 test tour') {
    const slug = `t10-${randomUUID()}`;
    const [row] = await getDb()
      .insert(tours)
      .values({
        slug,
        status,
        region: 'central',
        days: 2,
        seasons: ['summer'],
        nameEn,
        typeEn: 'Test',
        timingEn: 'Always',
        introductionEn: 'Test tour.',
        sortOrder,
      })
      .returning();
    tourIds.push(row.id);
    return row;
  }

  async function insertGear(active: boolean, priceCents = 100) {
    const id = `t10-${randomUUID()}`;
    await getDb()
      .insert(gearItems)
      .values({ id, nameEn: 'T10 test gear', whyEn: 'Test.', priceCents, photoUrl: `/gear/${id}.webp`, active });
    gearIds.push(id);
    return id;
  }

  const dayOffset = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

  it('lists published tours only', async () => {
    const draft = await insertTour('draft');
    const archived = await insertTour('archived');
    const published = await insertTour('published');

    const slugs = (await listPublishedTours()).map((tour) => tour.id);
    expect(slugs).toContain(published.slug);
    expect(slugs).not.toContain(draft.slug);
    expect(slugs).not.toContain(archived.slug);

    expect(await getPublishedTourBySlug(published.slug)).toMatchObject({ id: published.slug, name: 'T10 test tour' });
    expect(await getPublishedTourBySlug(draft.slug)).toBeUndefined();
    expect(await getPublishedTourBySlug(archived.slug)).toBeUndefined();
    expect(await getPublishedTourBySlug(`t10-${randomUUID()}`)).toBeUndefined();
  });

  it('orders by sort_order, then name', async () => {
    const second = await insertTour('published', 100_001, 'B tour');
    const third = await insertTour('published', 100_001, 'C tour');
    const first = await insertTour('published', 100_000, 'Z tour');

    const mine = new Set([first.slug, second.slug, third.slug]);
    const order = (await listPublishedTours()).map((tour) => tour.id).filter((slug) => mine.has(slug));
    expect(order).toEqual([first.slug, second.slug, third.slug]);
  });

  it('loads photos, days and only upcoming departures, with seatsLeft', async () => {
    const tour = await insertTour('published');
    const db = getDb();
    const [cover, second] = await db
      .insert(tourPhotos)
      .values([
        { tourId: tour.id, url: '/photos/second.webp', altEn: 'Second', position: 1 },
        { tourId: tour.id, url: '/photos/cover.webp', altEn: 'Cover', position: 0 },
      ])
      .returning()
      .then((rows) => [rows.find((row) => row.position === 0)!, rows.find((row) => row.position === 1)!] as const);
    await db.insert(tourDays).values({
      tourId: tour.id,
      position: 0,
      daysLabelEn: 'Day 1',
      titleEn: 'Arrive',
      descriptionEn: 'Arrive.',
      placeEn: 'Ulaanbaatar',
      meals: ['dinner'],
      photoId: second.id,
    });
    await db.insert(departures).values([
      { tourId: tour.id, startDate: dayOffset(-30), capacity: 10, seatsTaken: 2, priceCents: 90000 },
      { tourId: tour.id, startDate: dayOffset(60), capacity: 10, seatsTaken: 4, priceCents: 120000, noteEn: 'Later' },
      { tourId: tour.id, startDate: dayOffset(30), capacity: 8, seatsTaken: 8, priceCents: 110000 },
    ]);

    const dto = await getPublishedTourBySlug(tour.slug);
    expect(dto?.days).toBe(2); // the column, not the itineraryDays relation
    expect(dto?.photo).toEqual({ url: cover.url, alt: 'Cover' });
    expect(dto?.photos.map((photo) => photo.alt)).toEqual(['Cover', 'Second']);
    expect(dto?.itinerary).toHaveLength(1);
    expect(dto?.itinerary[0]).toMatchObject({ title: 'Arrive', meals: ['dinner'], photo: { url: second.url, alt: 'Second' } });
    expect(dto?.departures.map((departure) => [departure.startDate, departure.seatsLeft])).toEqual([
      [dayOffset(30), 0],
      [dayOffset(60), 6],
    ]);
  });

  it('returns active gear from listActiveGear, and inactive gear from getGearByIds', async () => {
    const active = await insertGear(true, 250);
    const inactive = await insertGear(false, 300);

    const listed = (await listActiveGear()).map((item) => item.id);
    expect(listed).toContain(active);
    expect(listed).not.toContain(inactive);

    const byIds = await getGearByIds([active, inactive, 'no-such-gear']);
    expect(byIds.map((item) => [item.id, item.active, item.priceCents]).sort()).toEqual(
      [
        [active, true, 250],
        [inactive, false, 300],
      ].sort(),
    );
    expect(await getGearByIds([])).toEqual([]);
  });
});

import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AdminTourError,
  STALE_TOUR_MESSAGE,
  addPhoto,
  archiveTour,
  clearTourVideo,
  completeness,
  createDeparture,
  createTour,
  deleteDeparture,
  deletePhoto,
  duplicateTour,
  getAdminTour,
  listAdminTours,
  publishProblems,
  publishTour,
  reorderPhotos,
  restoreTour,
  setTourVideo,
  slugify,
  unpublishTour,
  updateDeparture,
  updatePhoto,
  updateTour,
  type AdminTour,
  type TourDocumentInput,
} from './admin-tours.js';
import { listPublishedTours, toTourDTO, type TourRow } from './catalog.js';
import { getDb } from './client.js';
import { bookings, departures, tours, type BookingStatus } from './schema/index.js';
import { describeDb, uniqueEmail } from './test/db.js';

/** Resolves to the AdminTourError a promise rejects with (fails the test when it resolves). */
async function rejection(promise: Promise<unknown>): Promise<AdminTourError> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(AdminTourError);
  return error as AdminTourError;
}

const basics = {
  nameEn: 'Gobi',
  nameMn: null,
  typeEn: '',
  typeMn: null,
  timingEn: '',
  timingMn: null,
  introductionEn: '',
  introductionMn: null,
};

describe('slugify', () => {
  it('folds diacritics and symbols into ASCII kebab-case', () => {
    expect(slugify('  Khövsgöl Lake & Taiga — Tour!  ')).toBe('khovsgol-lake-taiga-tour');
    expect(slugify('Crème Brûlée 2027')).toBe('creme-brulee-2027');
  });

  it('falls back to "tour" when nothing ASCII is left', () => {
    expect(slugify('Говийн аялал')).toBe('tour');
    expect(slugify('!!!')).toBe('tour');
  });

  it('caps the length without a trailing hyphen', () => {
    const slug = slugify(`${'a'.repeat(79)} b`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('completeness', () => {
  it('counts the four basics when there are no days', () => {
    expect(completeness({ ...basics, typeEn: 'Desert', nameMn: 'Говь' }, [])).toEqual({ en: 50, mn: 25 });
  });

  it('adds every day title and description, ignoring whitespace-only text', () => {
    const days = [
      { titleEn: 'Day 1', titleMn: 'Өдөр 1', descriptionEn: 'Drive', descriptionMn: '  ' },
      { titleEn: 'Day 2', titleMn: null, descriptionEn: '', descriptionMn: null },
    ];
    // EN: name + 3 of 4 day fields = 4 of 8. MN: 1 of 8.
    expect(completeness(basics, days)).toEqual({ en: 50, mn: 13 });
  });
});

describe('publishProblems', () => {
  const complete = {
    ...basics,
    typeEn: 'Desert',
    timingEn: 'Summer',
    introductionEn: 'Intro',
    region: 'gobi' as const,
    days: 3,
    seasons: ['summer' as const],
    photos: [{ altEn: 'Dunes' }],
    itineraryDays: [{ titleEn: 'Day 1', descriptionEn: 'Drive' }],
  };

  it('accepts a complete tour', () => {
    expect(publishProblems(complete)).toEqual({});
  });

  it('lists every missing requirement by field path', () => {
    expect(
      publishProblems({ ...complete, nameEn: ' ', typeEn: '', timingEn: '', introductionEn: '', seasons: [], days: 0, photos: [], itineraryDays: [] }),
    ).toEqual({
      nameEn: expect.any(String),
      typeEn: expect.any(String),
      timingEn: expect.any(String),
      introductionEn: expect.any(String),
      days: expect.any(String),
      seasons: expect.any(String),
      photos: expect.any(String),
      itinerary: expect.any(String),
    });
  });

  it('points at the photo and day that miss English text', () => {
    expect(
      publishProblems({
        ...complete,
        photos: [{ altEn: 'Dunes' }, { altEn: '' }],
        itineraryDays: [complete.itineraryDays[0], { titleEn: '', descriptionEn: ' ' }],
      }),
    ).toEqual({
      'photos.1.altEn': expect.any(String),
      'itinerary.1.titleEn': expect.any(String),
      'itinerary.1.descriptionEn': expect.any(String),
    });
  });
});

describe('public DTO price (rule 10)', () => {
  const row = (priceFromCents: number | null, prices: number[]) =>
    ({
      ...basics,
      id: 't',
      slug: 's',
      status: 'published',
      region: 'gobi',
      days: 1,
      seasons: [],
      difficulty: null,
      maxGroup: null,
      priceFromCents,
      inclusions: [],
      sortOrder: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      publishedAt: new Date(),
      photos: [],
      itineraryDays: [],
      departures: prices.map((priceCents, index) => ({
        id: `d${index}`,
        tourId: 't',
        startDate: `2099-01-0${index + 1}`,
        capacity: 5,
        seatsTaken: 0,
        priceCents,
        noteEn: null,
        noteMn: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
    }) as TourRow;

  it('falls back to the lowest departure price', () => {
    expect(toTourDTO(row(null, [120000, 90000, 110000])).priceFromCents).toBe(90000);
  });

  it('keeps an explicit price, and stays null without departures', () => {
    expect(toTourDTO(row(50000, [90000])).priceFromCents).toBe(50000);
    expect(toTourDTO(row(null, [])).priceFromCents).toBeNull();
  });
});

describe('malformed ids', () => {
  it('are 404s before any query runs', async () => {
    expect((await rejection(getAdminTour('not-a-uuid'))).code).toBe('TOUR_NOT_FOUND');
    expect((await rejection(deleteDeparture('42'))).code).toBe('DEPARTURE_NOT_FOUND');
    expect((await rejection(deletePhoto('x'))).code).toBe('PHOTO_NOT_FOUND');
  });
});

describeDb('admin tours (database)', () => {
  const created: string[] = [];
  const bookingIds: string[] = [];
  const dayOffset = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const uniqueName = () => `Test T40 ${randomUUID().slice(0, 8)}`;

  async function newTour(name = uniqueName()): Promise<AdminTour> {
    const tour = await createTour({ nameEn: name, region: 'gobi', days: 3 });
    created.push(tour.id);
    return tour;
  }

  /** The PUT body for a loaded tour, with overrides. */
  function documentOf(tour: AdminTour, patch: Partial<TourDocumentInput> = {}): TourDocumentInput {
    return {
      updatedAt: tour.updatedAt,
      slug: tour.slug,
      region: tour.region,
      days: tour.days,
      seasons: tour.seasons,
      difficulty: tour.difficulty,
      maxGroup: tour.maxGroup,
      nameEn: tour.nameEn,
      nameMn: tour.nameMn,
      typeEn: tour.typeEn,
      typeMn: tour.typeMn,
      timingEn: tour.timingEn,
      timingMn: tour.timingMn,
      introductionEn: tour.introductionEn,
      introductionMn: tour.introductionMn,
      priceFromCents: tour.priceFromCents,
      inclusions: tour.inclusions,
      itinerary: tour.itinerary.map(({ position: _position, ...day }) => day),
      ...patch,
    };
  }

  const day = (title: string, photoId: string | null = null) => ({
    daysLabelEn: title,
    daysLabelMn: null,
    titleEn: title,
    titleMn: null,
    descriptionEn: `${title} description`,
    descriptionMn: null,
    placeEn: 'Gobi',
    placeMn: null,
    overnightEn: null,
    overnightMn: null,
    driveEn: null,
    driveMn: null,
    meals: ['breakfast' as const],
    photoId,
    panoramaUrl: null as string | null,
  });

  const photo = (n: number) => ({
    url: `https://example.com/t40/${randomUUID()}-${n}.webp`,
    width: 1600,
    height: 1067,
    altEn: `Photo ${n}`,
    altMn: null,
  });

  afterEach(async () => {
    if (bookingIds.length > 0) await getDb().delete(bookings).where(inArray(bookings.id, bookingIds.splice(0)));
    if (created.length > 0) await getDb().delete(tours).where(inArray(tours.id, created.splice(0)));
  });

  it('creates a draft with a unique slug: base, -2, -3', async () => {
    const name = uniqueName();
    const [a, b, c] = [await newTour(name), await newTour(name), await newTour(name)];
    const base = slugify(name);
    expect([a.slug, b.slug, c.slug]).toEqual([base, `${base}-2`, `${base}-3`]);
    expect(a).toMatchObject({ status: 'draft', slugLocked: false, days: 3, itinerary: [], photos: [], departures: [] });
    expect(a.completeness).toEqual({ en: 25, mn: 0 });
  });

  it('rejects a stale save with 409 and keeps the first save', async () => {
    const tour = await newTour();
    const saved = await updateTour(tour.id, documentOf(tour, { typeEn: 'First save' }));
    expect(saved.updatedAt).not.toBe(tour.updatedAt);

    const error = await rejection(updateTour(tour.id, documentOf(tour, { typeEn: 'Second save' })));
    expect(error.code).toBe('STALE_TOUR');
    expect(error.message).toBe(STALE_TOUR_MESSAGE);
    expect((await getAdminTour(tour.id)).typeEn).toBe('First save');
  });

  it('lets exactly one of two concurrent saves win; the other gets STALE_TOUR', async () => {
    const tour = await newTour();
    const results = await Promise.allSettled([
      updateTour(tour.id, documentOf(tour, { typeEn: 'A', itinerary: [day('A1')] })),
      updateTour(tour.id, documentOf(tour, { typeEn: 'B', itinerary: [day('B1'), day('B2')] })),
    ]);
    const won = results.filter((result) => result.status === 'fulfilled');
    const lost = results.filter((result) => result.status === 'rejected');
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
    expect((lost[0] as PromiseRejectedResult).reason).toMatchObject({ code: 'STALE_TOUR' });

    const winner = (won[0] as PromiseFulfilledResult<AdminTour>).value;
    const stored = await getAdminTour(tour.id);
    expect(stored.typeEn).toBe(winner.typeEn);
    expect(stored.itinerary.map((d) => d.titleEn)).toEqual(winner.typeEn === 'A' ? ['A1'] : ['B1', 'B2']);
  });

  it('accepts the updatedAt of a row written with microsecond precision', async () => {
    const [row] = await getDb()
      .insert(tours)
      .values({ slug: `test-t40-${randomUUID()}`, region: 'altai', days: 2, seasons: [], nameEn: 'Micro', typeEn: '', timingEn: '', introductionEn: '' })
      .returning({ id: tours.id });
    created.push(row.id);
    const tour = await getAdminTour(row.id);
    await expect(updateTour(tour.id, documentOf(tour, { typeEn: 'Saved' }))).resolves.toMatchObject({ typeEn: 'Saved' });
  });

  it('diffs days by id: keeps, updates, reorders, adds and deletes', async () => {
    const tour = await newTour();
    const first = await updateTour(tour.id, documentOf(tour, { itinerary: [day('One'), day('Two'), day('Three')] }));
    const [one, two, three] = first.itinerary;

    const second = await updateTour(
      tour.id,
      documentOf(first, {
        itinerary: [
          { ...documentOf(first).itinerary[2] },
          { ...documentOf(first).itinerary[0], titleEn: 'One edited' },
          day('Four'),
        ],
      }),
    );
    expect(second.itinerary.map((d) => [d.titleEn, d.position])).toEqual([
      ['Three', 0],
      ['One edited', 1],
      ['Four', 2],
    ]);
    expect(second.itinerary[0].id).toBe(three.id);
    expect(second.itinerary[1].id).toBe(one.id);
    expect(second.itinerary.map((d) => d.id)).not.toContain(two.id);
  });

  it('rejects a day id or photoId that belongs to another tour', async () => {
    const other = await newTour();
    const otherPhoto = await addPhoto(other.id, photo(1));
    const otherDays = await updateTour(other.id, documentOf(other, { itinerary: [day('Other')] }));
    const tour = await newTour();

    const error = await rejection(
      updateTour(
        tour.id,
        documentOf(tour, { itinerary: [{ ...day('X'), id: otherDays.itinerary[0].id }, day('Y', otherPhoto.id)] }),
      ),
    );
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(error.fields ?? {}).sort()).toEqual(['itinerary.0.id', 'itinerary.1.photoId']);
    expect((await getAdminTour(tour.id)).itinerary).toEqual([]);
  });

  it('allows a slug change on a never-published tour, then locks it after publishing', async () => {
    const tour = await newTour();
    const renamed = await updateTour(tour.id, documentOf(tour, { slug: `${tour.slug}-renamed` }));
    expect(renamed.slug).toBe(`${tour.slug}-renamed`);

    const taken = await newTour();
    expect((await rejection(updateTour(tour.id, documentOf(renamed, { slug: taken.slug })))).code).toBe('SLUG_TAKEN');

    await addPhoto(tour.id, photo(1));
    const ready = await updateTour(
      tour.id,
      documentOf(renamed, { typeEn: 'Desert', timingEn: 'Summer', introductionEn: 'Intro', seasons: ['summer'], itinerary: [day('One')] }),
    );
    const published = await publishTour(tour.id);
    expect(published.slugLocked).toBe(true);
    const error = await rejection(updateTour(tour.id, documentOf(published, { slug: `${ready.slug}-again` })));
    expect(error.code).toBe('SLUG_LOCKED');
  });

  it('refuses to publish an incomplete tour with the field list, then publishes and unpublishes', async () => {
    const tour = await newTour();
    const error = await rejection(publishTour(tour.id));
    expect(error.code).toBe('NOT_PUBLISHABLE');
    expect(Object.keys(error.fields ?? {}).sort()).toEqual(
      ['introductionEn', 'itinerary', 'photos', 'seasons', 'timingEn', 'typeEn'].sort(),
    );

    await addPhoto(tour.id, { ...photo(1), altEn: 'Dunes' });
    const ready = await updateTour(
      tour.id,
      documentOf(await getAdminTour(tour.id), {
        typeEn: 'Desert',
        timingEn: 'Summer',
        introductionEn: 'Intro',
        seasons: ['summer'],
        itinerary: [day('One')],
      }),
    );
    const published = await publishTour(tour.id);
    expect(published.status).toBe('published');
    expect(published.publishedAt).not.toBeNull();
    expect(published.updatedAt).not.toBe(ready.updatedAt);

    const draft = await unpublishTour(tour.id);
    expect(draft).toMatchObject({ status: 'draft', slugLocked: true, publishedAt: published.publishedAt });
  });

  it('duplicates photos and days (photo links remapped) but not departures', async () => {
    const panoramaUrl = 'https://www.google.com/maps/embed?pb=!4v1!6m8!1m7!1sAbC-dEf_123!2m2!1d47.98!2d107.46!3f90!4f0!5f0.78';
    const tour = await newTour();
    const cover = await addPhoto(tour.id, photo(1));
    await addPhoto(tour.id, photo(2));
    await createDeparture(tour.id, { startDate: dayOffset(30), capacity: 8, priceCents: 100000, noteEn: null, noteMn: null });
    await updateTour(tour.id, documentOf(await getAdminTour(tour.id), { itinerary: [{ ...day('One', cover.id), panoramaUrl }, day('Two')] }));

    const copy = await duplicateTour(tour.id);
    created.push(copy.id);
    expect(copy).toMatchObject({ status: 'draft', slugLocked: false, nameEn: `${tour.nameEn} (copy)`, departures: [] });
    expect(copy.slug).not.toBe(tour.slug);
    expect(copy.photos.map((p) => p.url)).toEqual((await getAdminTour(tour.id)).photos.map((p) => p.url));
    expect(copy.photos.map((p) => p.id)).not.toContain(cover.id);
    expect(copy.itinerary.map((d) => d.titleEn)).toEqual(['One', 'Two']);
    expect(copy.itinerary[0].photoId).toBe(copy.photos[0].id);
    expect(copy.itinerary.map((d) => d.panoramaUrl)).toEqual([panoramaUrl, null]);
  });

  it('sets, replaces and clears the card clip without making an open editor stale', async () => {
    const tour = await newTour();
    expect(tour).toMatchObject({ featured: false, video: null });
    const clip = (name: string) => ({
      url: `https://example.com/t40/${randomUUID()}-${name}.mp4`,
      posterUrl: `https://example.com/t40/${randomUUID()}-${name}.webp`,
    });

    const first = clip('first');
    expect(await setTourVideo(tour.id, first)).toEqual({ video: first, previous: null });
    const second = clip('second');
    expect(await setTourVideo(tour.id, second)).toEqual({ video: second, previous: first });

    const loaded = await getAdminTour(tour.id);
    expect(loaded.video).toEqual(second);
    expect(loaded.updatedAt).toBe(tour.updatedAt);
    // The editor's draft from before the upload still saves, and the save keeps the clip.
    const saved = await updateTour(tour.id, documentOf(tour, { featured: true }));
    expect(saved).toMatchObject({ featured: true, video: second });
    // A body without `featured` leaves it as it is.
    const { featured: _featured, ...withoutFeatured } = documentOf(saved);
    expect((await updateTour(tour.id, withoutFeatured)).featured).toBe(true);

    const copy = await duplicateTour(tour.id);
    created.push(copy.id);
    expect(copy).toMatchObject({ featured: false, video: second });

    expect(await clearTourVideo(tour.id)).toEqual(second);
    expect(await clearTourVideo(tour.id)).toBeNull();
    expect((await getAdminTour(tour.id)).video).toBeNull();
    expect((await rejection(setTourVideo(randomUUID(), first))).code).toBe('TOUR_NOT_FOUND');
    expect((await rejection(clearTourVideo(randomUUID()))).code).toBe('TOUR_NOT_FOUND');
  });

  it('archives (idempotently) and restores to draft', async () => {
    const tour = await newTour();
    expect((await archiveTour(tour.id)).status).toBe('archived');
    expect((await archiveTour(tour.id)).status).toBe('archived');
    expect((await restoreTour(tour.id)).status).toBe('draft');
    expect((await rejection(archiveTour(randomUUID()))).code).toBe('TOUR_NOT_FOUND');
  });

  it('keeps a departure while a booking that is not cancelled references it', async () => {
    const tour = await newTour();
    const input = { startDate: dayOffset(20), capacity: 10, priceCents: 90000, noteEn: null, noteMn: null };
    const book = async (departureId: string, status: BookingStatus) => {
      const [row] = await getDb()
        .insert(bookings)
        .values({
          code: `BK-T-${randomUUID()}`,
          status,
          direction: 'inbound',
          tourId: tour.id,
          departureId,
          datesFlexible: true,
          adults: 2,
          contactName: 'Test',
          contactEmail: uniqueEmail(),
        })
        .returning();
      bookingIds.push(row.id);
      return row;
    };

    // seats_taken stays 0 for all of these: only the bookings table knows about them.
    for (const status of ['new', 'contacted', 'confirmed'] as const) {
      const departure = await createDeparture(tour.id, input);
      const booking = await book(departure.id, status);

      const error = await rejection(deleteDeparture(departure.id));
      expect(error.code).toBe('DEPARTURE_HAS_BOOKINGS');
      expect(error.message).toContain('1 open or confirmed booking,');
      const [kept] = await getDb().select().from(bookings).where(eq(bookings.id, booking.id));
      expect(kept.departureId).toBe(departure.id);
    }

    const free = await createDeparture(tour.id, input);
    const cancelled = await book(free.id, 'cancelled');
    await deleteDeparture(free.id);
    const [left] = await getDb().select().from(bookings).where(eq(bookings.id, cancelled.id));
    expect(left.departureId).toBeNull();
  });

  it('enforces the departure capacity and booking rules', async () => {
    const tour = await newTour();
    const past = await createDeparture(tour.id, { startDate: dayOffset(-10), capacity: 5, priceCents: 1, noteEn: null, noteMn: null });
    const booked = await createDeparture(tour.id, { startDate: dayOffset(20), capacity: 10, priceCents: 90000, noteEn: 'Full moon', noteMn: null });
    await getDb().update(departures).set({ seatsTaken: 4 }).where(eq(departures.id, booked.id));

    const below = await rejection(updateDeparture(booked.id, { capacity: 3 }));
    expect(below.code).toBe('CAPACITY_BELOW_TAKEN');
    expect(await updateDeparture(booked.id, { capacity: 4, priceCents: 95000 })).toMatchObject({
      capacity: 4,
      seatsLeft: 0,
      priceCents: 95000,
      noteEn: 'Full moon',
    });

    expect((await rejection(deleteDeparture(booked.id))).code).toBe('DEPARTURE_HAS_BOOKINGS');
    await deleteDeparture(past.id);
    expect((await rejection(deleteDeparture(past.id))).code).toBe('DEPARTURE_NOT_FOUND');
    expect((await rejection(updateDeparture(randomUUID(), { capacity: 9 }))).code).toBe('DEPARTURE_NOT_FOUND');
    expect((await rejection(createDeparture(randomUUID(), { startDate: dayOffset(1), capacity: 1, priceCents: 0, noteEn: null, noteMn: null }))).code).toBe('TOUR_NOT_FOUND');

    const read = await getAdminTour(tour.id);
    expect(read.departures.map((d) => d.id)).toEqual([booked.id]);
  });

  it('shows past departures in the editor', async () => {
    const tour = await newTour();
    await createDeparture(tour.id, { startDate: dayOffset(-10), capacity: 5, priceCents: 1, noteEn: null, noteMn: null });
    expect((await getAdminTour(tour.id)).departures).toHaveLength(1);
  });

  it('appends, reorders, relabels and deletes photos', async () => {
    const tour = await newTour();
    const [a, b, c] = [await addPhoto(tour.id, photo(1)), await addPhoto(tour.id, photo(2)), await addPhoto(tour.id, photo(3))];
    expect([a.position, b.position, c.position]).toEqual([0, 1, 2]);

    expect((await reorderPhotos(tour.id, [c.id, a.id, b.id])).map((p) => p.id)).toEqual([c.id, a.id, b.id]);
    expect((await rejection(reorderPhotos(tour.id, [c.id, a.id]))).code).toBe('VALIDATION_FAILED');
    expect((await rejection(reorderPhotos(tour.id, [c.id, a.id, a.id]))).code).toBe('VALIDATION_FAILED');

    expect(await updatePhoto(b.id, { altMn: 'Зураг' })).toMatchObject({ altEn: 'Photo 2', altMn: 'Зураг' });

    await updateTour(tour.id, documentOf(await getAdminTour(tour.id), { itinerary: [day('One', a.id)] }));
    expect(await deletePhoto(a.id)).toEqual({ url: a.url });
    const after = await getAdminTour(tour.id);
    expect(after.photos.map((p) => [p.id, p.position])).toEqual([
      [c.id, 0],
      [b.id, 1],
    ]);
    expect(after.itinerary[0].photoId).toBeNull();
    expect((await rejection(deletePhoto(a.id))).code).toBe('PHOTO_NOT_FOUND');
  });

  it('lists tours with the fallback price, cover, next departure and counts', async () => {
    const tour = await newTour();
    const cover = await addPhoto(tour.id, photo(1));
    await addPhoto(tour.id, photo(2));
    const departure = (days: number, priceCents: number) =>
      createDeparture(tour.id, { startDate: dayOffset(days), capacity: 5, priceCents, noteEn: null, noteMn: null });
    await departure(-5, 1000);
    await departure(40, 130000);
    await departure(10, 120000);

    const drafts = await listAdminTours({ status: 'draft' });
    const item = drafts.find((row) => row.id === tour.id);
    expect(item).toMatchObject({
      status: 'draft',
      priceFromCents: 120000,
      coverUrl: cover.url,
      nextDepartureDate: dayOffset(10),
      upcomingDepartureCount: 2,
      completeness: { en: 25, mn: 0 },
    });
    expect((await listAdminTours({ status: 'archived' })).some((row) => row.id === tour.id)).toBe(false);
  });

  it('shows a published edit on the public catalogue with the fallback price', async () => {
    const tour = await newTour();
    await addPhoto(tour.id, photo(1));
    await createDeparture(tour.id, { startDate: dayOffset(15), capacity: 5, priceCents: 88000, noteEn: null, noteMn: null });
    await updateTour(
      tour.id,
      documentOf(await getAdminTour(tour.id), {
        typeEn: 'Desert',
        timingEn: 'Summer',
        introductionEn: 'Edited intro',
        seasons: ['summer'],
        itinerary: [day('One')],
      }),
    );
    await publishTour(tour.id);

    const dto = (await listPublishedTours()).find((row) => row.id === tour.slug);
    expect(dto).toMatchObject({ introduction: 'Edited intro', priceFromCents: 88000, featured: false, video: null });
  });
});

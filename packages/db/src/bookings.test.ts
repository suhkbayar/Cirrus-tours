import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  BOOKING_PAGE_SIZE,
  BOOKING_TRANSITIONS,
  BookingInputError,
  BookingTransitionError,
  bookingListQuerySchema,
  bookingStatuses,
  countBookingsByStatus,
  createBooking,
  getBookingByCode,
  listBookings,
  updateBooking,
} from './bookings.js';
import { getDb } from './client.js';
import { bookings, departures, gearItems, tours, type BookingStatus, type NewBooking } from './schema/index.js';
import { describeDb, uniqueEmail } from './test/db.js';
import type { BookingRequest } from './types.js';

/** Messages and constraint names along an error's `cause` chain. */
function errorChain(error: unknown): string {
  const parts: string[] = [];
  for (let current = error; current instanceof Error; current = current.cause) {
    parts.push(current.message);
    const constraint = (current as { constraint?: unknown }).constraint;
    if (typeof constraint === 'string') parts.push(constraint);
  }
  return parts.join(' | ');
}

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the promise to reject.');
}

const allPairs = bookingStatuses.flatMap((from) => bookingStatuses.map((to) => [from, to] as const));
const allowedPairs = allPairs.filter(([from, to]) => BOOKING_TRANSITIONS[from].includes(to));
const refusedPairs = allPairs.filter(([from, to]) => from !== to && !BOOKING_TRANSITIONS[from].includes(to));

// No database needed: the table is the contract the admin SPA mirrors.
describe('BOOKING_TRANSITIONS', () => {
  it('is exactly the table from the task', () => {
    expect(BOOKING_TRANSITIONS).toEqual({
      new: ['contacted', 'confirmed', 'cancelled'],
      contacted: ['confirmed', 'cancelled'],
      confirmed: ['cancelled'],
      cancelled: ['new'],
    });
  });

  it('names every status and never lists a status as a move to itself', () => {
    expect(Object.keys(BOOKING_TRANSITIONS).sort()).toEqual([...bookingStatuses].sort());
    for (const status of bookingStatuses) expect(BOOKING_TRANSITIONS[status]).not.toContain(status);
  });

  it('carries a code on BookingTransitionError', () => {
    const error = new BookingTransitionError('DEPARTURE_FULL', 'Full.');
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('DEPARTURE_FULL');
    expect(error.name).toBe('BookingTransitionError');
  });
});

describeDb('bookings', () => {
  const run = randomUUID().slice(0, 8);
  // Only what this run created is ever deleted: by id, plus by the unique emails it generated.
  const createdIds: string[] = [];
  const createdEmails: string[] = [];
  const tourIds: string[] = [];
  const gearIds: string[] = [];

  const slugs = { published: `test-t30-${run}-published`, draft: `test-t30-${run}-draft`, other: `test-t30-${run}-other` };
  const gear = { active: `test-t30-${run}-lamp`, inactive: `test-t30-${run}-old`, unknown: `test-t30-${run}-missing` };
  const ids = { upcoming: '', past: '', otherUpcoming: '', tour: '' };

  async function insertTour(slug: string, status: 'draft' | 'published', nameEn: string) {
    const [tour] = await getDb()
      .insert(tours)
      .values({
        slug,
        status,
        region: 'gobi',
        days: 3,
        seasons: ['summer'],
        nameEn,
        typeEn: 'Test type',
        timingEn: 'Test timing',
        introductionEn: 'Test introduction',
      })
      .returning();
    tourIds.push(tour.id);
    return tour;
  }

  beforeAll(async () => {
    const db = getDb();
    const published = await insertTour(slugs.published, 'published', `Test T30 Tour ${run}`);
    await insertTour(slugs.draft, 'draft', `Test T30 Draft ${run}`);
    const other = await insertTour(slugs.other, 'published', `Test T30 Other ${run}`);
    ids.tour = published.id;

    const [upcoming, past] = await db
      .insert(departures)
      .values([
        { tourId: published.id, startDate: '2999-01-01', capacity: 10, priceCents: 100_000 },
        { tourId: published.id, startDate: '2000-01-01', capacity: 10, priceCents: 100_000 },
      ])
      .returning();
    const [otherUpcoming] = await db
      .insert(departures)
      .values({ tourId: other.id, startDate: '2999-02-01', capacity: 10, priceCents: 100_000 })
      .returning();
    ids.upcoming = upcoming.id;
    ids.past = past.id;
    ids.otherUpcoming = otherUpcoming.id;

    gearIds.push(gear.active, gear.inactive);
    await db.insert(gearItems).values([
      { id: gear.active, nameEn: 'Test T30 Lamp', whyEn: 'Test', priceCents: 750, photoUrl: '/x.webp', active: true },
      { id: gear.inactive, nameEn: 'Test T30 Old', whyEn: 'Test', priceCents: 900, photoUrl: '/x.webp', active: false },
    ]);
  });

  async function cleanBookings() {
    const db = getDb();
    if (createdIds.length > 0) await db.delete(bookings).where(inArray(bookings.id, createdIds));
    // Covers a booking whose id was not recorded.
    if (createdEmails.length > 0) await db.delete(bookings).where(inArray(bookings.contactEmail, createdEmails));
    createdIds.length = 0;
    createdEmails.length = 0;
  }

  afterEach(cleanBookings);

  afterAll(async () => {
    await cleanBookings();
    const db = getDb();
    // Departures go with their tour through the foreign key cascade.
    if (tourIds.length > 0) await db.delete(tours).where(inArray(tours.id, tourIds));
    if (gearIds.length > 0) await db.delete(gearItems).where(inArray(gearItems.id, gearIds));
  });

  function request(overrides: Partial<BookingRequest> = {}): BookingRequest {
    const email = uniqueEmail();
    createdEmails.push(email);
    return {
      direction: 'inbound',
      tourSlug: slugs.published,
      departureId: ids.upcoming,
      dateFrom: '2999-01-01',
      dateTo: '2999-01-05',
      datesFlexible: false,
      adults: 2,
      children: 1,
      interests: ['Horse riding'],
      notes: 'Test note',
      gift: false,
      contact: { name: 'Test Customer', email, phone: '+976 0000 0000' },
      preferredChannel: 'whatsapp',
      gear: [{ id: gear.active, quantity: 2 }],
      ...overrides,
    };
  }

  async function book(overrides: Partial<BookingRequest> = {}) {
    const booking = await createBooking(request(overrides));
    createdIds.push(booking.id);
    return booking;
  }

  /** A row inserted directly, so a test can pick any column value, including ones createBooking never writes. */
  async function insertRaw(overrides: Partial<NewBooking> = {}) {
    const email = uniqueEmail();
    createdEmails.push(email);
    const [booking] = await getDb()
      .insert(bookings)
      .values({
        code: `BK-T30${randomUUID().slice(0, 6).toUpperCase()}`,
        direction: 'inbound',
        datesFlexible: true,
        adults: 2,
        contactName: 'Test Customer',
        contactEmail: email,
        ...overrides,
      })
      .returning();
    createdIds.push(booking.id);
    return booking;
  }

  async function countByEmail(email: string) {
    const rows = await getDb().select({ id: bookings.id }).from(bookings).where(eq(bookings.contactEmail, email));
    return rows.length;
  }

  describe('createBooking', () => {
    it('stores a booking with a BK- code and the new status', async () => {
      const booking = await book();

      expect(booking.code).toMatch(/^BK-[A-HJ-NP-Z2-9]{8}$/);
      expect(booking.status).toBe('new');
      expect(booking.statusChangedBy).toBeNull();
      expect(booking.staffNotes).toBe('');
      expect(booking.adults).toBe(2);
      expect(booking.children).toBe(1);
      expect(booking.interests).toEqual(['Horse riding']);
      expect(booking.dateFrom).toBe('2999-01-01');
      expect(booking.departureId).toBe(ids.upcoming);
      expect(booking.preferredChannel).toBe('whatsapp');
      expect(booking.statusChangedAt).toBeInstanceOf(Date);
    });

    it('snapshots the tour name from the database', async () => {
      const booking = await book();

      expect(booking.tourId).toBe(ids.tour);
      expect(booking.tourName).toBe(`Test T30 Tour ${run}`);
    });

    it('snapshots gear names and prices from the database, whatever the client sends', async () => {
      const lie = { id: gear.active, quantity: 3, name: 'Free lamp', unitPriceCents: 1 };
      const booking = await book({ gear: [lie] });

      expect(booking.gear).toEqual([
        { gearId: gear.active, name: 'Test T30 Lamp', quantity: 3, unitPriceCents: 750 },
      ]);
    });

    it('keeps the stored name when the tour is renamed later', async () => {
      const booking = await book();
      await getDb().update(tours).set({ nameEn: `Renamed ${run}` }).where(eq(tours.id, ids.tour));
      try {
        const stored = await getBookingByCode(booking.code);
        expect(stored?.tourName).toBe(`Test T30 Tour ${run}`);
      } finally {
        await getDb().update(tours).set({ nameEn: `Test T30 Tour ${run}` }).where(eq(tours.id, ids.tour));
      }
    });

    it('stores an outbound trip without a tour or a name', async () => {
      const booking = await book({
        direction: 'outbound',
        destination: 'Kyrgyzstan',
        tourSlug: undefined,
        departureId: undefined,
        gear: [],
      });

      expect(booking.direction).toBe('outbound');
      expect(booking.destination).toBe('Kyrgyzstan');
      expect(booking.tourId).toBeNull();
      expect(booking.tourName).toBeNull();
      expect(booking.gear).toEqual([]);
    });

    it('accepts a booking for a published tour without a departure', async () => {
      const booking = await book({ departureId: undefined });

      expect(booking.tourId).toBe(ids.tour);
      expect(booking.departureId).toBeNull();
    });

    it('keeps the booking when its tour is deleted (set null)', async () => {
      const tour = await insertTour(`test-t30-${run}-temp`, 'published', 'Temp');
      const booking = await book({ tourSlug: tour.slug, departureId: undefined });
      await getDb().delete(tours).where(eq(tours.id, tour.id));

      const stored = await getBookingByCode(booking.code);
      expect(stored?.tourId).toBeNull();
      expect(stored?.tourName).toBe('Temp');
    });

    describe('rejects', () => {
      async function expectRejected(overrides: Partial<BookingRequest>, fields: string[]) {
        const input = request(overrides);
        const error = await failureOf(createBooking(input));

        expect(error).toBeInstanceOf(BookingInputError);
        expect(Object.keys((error as BookingInputError).fields).sort()).toEqual(fields.sort());
        expect(await countByEmail(input.contact.email)).toBe(0);
      }

      it('a draft tour', async () => {
        await expectRejected({ tourSlug: slugs.draft, departureId: undefined }, ['tourSlug']);
      });

      it('an unknown tour', async () => {
        await expectRejected({ tourSlug: `test-t30-${run}-nope`, departureId: undefined }, ['tourSlug']);
      });

      it("another tour's departure", async () => {
        await expectRejected({ departureId: ids.otherUpcoming }, ['departureId']);
      });

      it('a past departure', async () => {
        await expectRejected({ departureId: ids.past }, ['departureId']);
      });

      it('an unknown departure', async () => {
        await expectRejected({ departureId: randomUUID() }, ['departureId']);
      });

      it('a departure without a tour', async () => {
        await expectRejected({ tourSlug: undefined }, ['departureId']);
      });

      it('unknown and inactive gear, naming the lines', async () => {
        await expectRejected(
          {
            gear: [
              { id: gear.active, quantity: 1 },
              { id: gear.unknown, quantity: 1 },
              { id: gear.inactive, quantity: 1 },
            ],
          },
          ['gear.1', 'gear.2'],
        );
      });

      it('every bad field at once', async () => {
        await expectRejected(
          { tourSlug: slugs.draft, departureId: undefined, gear: [{ id: gear.unknown, quantity: 1 }] },
          ['tourSlug', 'gear.0'],
        );
      });
    });
  });

  describe('database checks', () => {
    const cases: Array<[string, Partial<NewBooking>, string]> = [
      ['outbound without a destination', { direction: 'outbound', destination: null }, 'bookings_outbound_destination_check'],
      ['date_to before date_from', { dateFrom: '2999-02-10', dateTo: '2999-02-01' }, 'bookings_dates_order_check'],
      ['not flexible without date_from', { datesFlexible: false, dateFrom: null }, 'bookings_dates_required_check'],
      ['adults 0', { adults: 0 }, 'bookings_adults_check'],
      ['adults 51', { adults: 51 }, 'bookings_adults_check'],
      ['children -1', { children: -1 }, 'bookings_children_check'],
      ['children 51', { children: 51 }, 'bookings_children_check'],
      ['an unknown status', { status: 'bogus' as never }, 'booking_status'],
    ];

    it.each(cases)('rejects %s', async (_name, overrides, constraint) => {
      const error = await failureOf(insertRaw(overrides));
      expect(errorChain(error)).toContain(constraint);
    });

    it('accepts the boundary values', async () => {
      const lowest = await insertRaw({ adults: 1, children: 0 });
      const highest = await insertRaw({ adults: 50, children: 50 });
      const sameDay = await insertRaw({ dateFrom: '2999-03-01', dateTo: '2999-03-01', datesFlexible: false });
      const noDates = await insertRaw({ dateFrom: null, dateTo: null, datesFlexible: true });

      expect([lowest.adults, highest.adults, sameDay.dateTo, noDates.dateFrom]).toEqual([1, 50, '2999-03-01', null]);
    });

    it('rejects a duplicate code', async () => {
      const first = await insertRaw();
      const error = await failureOf(insertRaw({ code: first.code }));
      expect(errorChain(error)).toMatch(/unique|duplicate/i);
    });
  });

  describe('listBookings and countBookingsByStatus', () => {
    // Created far in the future, so they sort ahead of anything already in the table.
    const future = (minute: number) => new Date(Date.UTC(2999, 11, 31, 12, minute));

    it('filters by status', async () => {
      const contacted = [
        await insertRaw({ status: 'contacted', createdAt: future(1) }),
        await insertRaw({ status: 'contacted', createdAt: future(2) }),
      ];
      const fresh = await insertRaw({ status: 'new', createdAt: future(3) });

      const { items } = await listBookings({ status: 'contacted' });
      const mine = items.filter((item) => createdIds.includes(item.id));

      expect(items.every((item) => item.status === 'contacted')).toBe(true);
      expect(mine.map((item) => item.id)).toEqual([contacted[1].id, contacted[0].id]);
      expect(items.some((item) => item.id === fresh.id)).toBe(false);
    });

    it('lists newest first and pages with a cursor', async () => {
      const total = BOOKING_PAGE_SIZE + 2;
      const created: Awaited<ReturnType<typeof insertRaw>>[] = [];
      for (let i = 0; i < total; i++) created.push(await insertRaw({ createdAt: future(i) }));
      const newestFirst = created.map((booking) => booking.id).reverse();

      const first = await listBookings();
      expect(first.items.map((item) => item.id)).toEqual(newestFirst.slice(0, BOOKING_PAGE_SIZE));
      expect(first.nextCursor).not.toBeNull();
      expect(first.items[0]).not.toHaveProperty('cursorCreatedAt');

      const second = await listBookings({ cursor: first.nextCursor! });
      expect(second.items.slice(0, 2).map((item) => item.id)).toEqual(newestFirst.slice(BOOKING_PAGE_SIZE));
      expect(second.items.some((item) => first.items.some((seen) => seen.id === item.id))).toBe(false);
    });

    it('does not skip rows that share a created_at', async () => {
      const when = future(40);
      const rows: Awaited<ReturnType<typeof insertRaw>>[] = [];
      for (let i = 0; i < 3; i++) rows.push(await insertRaw({ createdAt: when }));

      const seen: string[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 50 && seen.length < 3; page++) {
        const result = await listBookings({ status: 'new', cursor });
        seen.push(...result.items.map((item) => item.id).filter((id) => rows.some((row) => row.id === id)));
        if (!result.nextCursor) break;
        cursor = result.nextCursor;
      }

      expect([...seen].sort()).toEqual(rows.map((row) => row.id).sort());
    });

    it('rejects a malformed cursor in the query schema', () => {
      expect(bookingListQuerySchema.safeParse({ cursor: 'garbage' }).success).toBe(false);
      expect(bookingListQuerySchema.safeParse({ status: 'bogus' }).success).toBe(false);
      expect(bookingListQuerySchema.safeParse({ status: 'new' }).success).toBe(true);
    });

    it('counts by status', async () => {
      const before = await countBookingsByStatus();
      await insertRaw({ status: 'new' });
      await insertRaw({ status: 'contacted' });
      await insertRaw({ status: 'contacted' });
      await insertRaw({ status: 'cancelled' });

      const after = await countBookingsByStatus();

      expect(after.new - before.new).toBe(1);
      expect(after.contacted - before.contacted).toBe(2);
      expect(after.confirmed - before.confirmed).toBe(0);
      expect(after.cancelled - before.cancelled).toBe(1);
      expect(after.all - before.all).toBe(4);
      expect(after.all).toBe(after.new + after.contacted + after.confirmed + after.cancelled);
    });
  });

  describe('getBookingByCode', () => {
    it('finds a booking by its code', async () => {
      const booking = await book();
      const found = await getBookingByCode(booking.code);
      expect(found?.id).toBe(booking.id);
    });

    it('returns undefined for an unknown code', async () => {
      expect(await getBookingByCode('BK-NOPE0000')).toBeUndefined();
    });
  });

  describe('updateBooking', () => {
    it('records who changed the status and when', async () => {
      const booking = await insertRaw();

      const updated = await updateBooking(booking.code, { status: 'contacted' }, 'staff-1');

      expect(updated?.status).toBe('contacted');
      expect(updated?.statusChangedBy).toBe('staff-1');
      expect(updated!.statusChangedAt.getTime()).toBeGreaterThan(booking.statusChangedAt.getTime());
      expect(updated!.updatedAt.getTime()).toBeGreaterThanOrEqual(booking.updatedAt.getTime());
    });

    it('leaves the status trail alone on a notes-only update', async () => {
      const booking = await insertRaw();

      const updated = await updateBooking(booking.code, { staffNotes: 'Called, no answer.' }, 'staff-1');

      expect(updated?.staffNotes).toBe('Called, no answer.');
      expect(updated?.status).toBe('new');
      expect(updated?.statusChangedBy).toBeNull();
      expect(updated?.statusChangedAt.getTime()).toBe(booking.statusChangedAt.getTime());
    });

    it('updates status and notes together', async () => {
      const booking = await insertRaw();

      const updated = await updateBooking(booking.code, { status: 'confirmed', staffNotes: 'Paid deposit.' }, 'staff-2');

      expect(updated).toMatchObject({ status: 'confirmed', staffNotes: 'Paid deposit.', statusChangedBy: 'staff-2' });
    });

    it('does not move the trail when the status is set to the value it already has', async () => {
      const booking = await insertRaw();
      const first = await updateBooking(booking.code, { status: 'contacted' }, 'staff-1');

      const again = await updateBooking(booking.code, { status: 'contacted' }, 'staff-2');

      expect(again?.statusChangedBy).toBe('staff-1');
      expect(again?.statusChangedAt.getTime()).toBe(first!.statusChangedAt.getTime());
    });

    describe('transitions', () => {
      it.each(allowedPairs)('allows %s -> %s', async (from, to) => {
        const booking = await insertRaw({ status: from });

        const updated = await updateBooking(booking.code, { status: to }, 'staff-1');

        expect(updated?.status).toBe(to);
        expect(updated?.statusChangedBy).toBe('staff-1');
      });

      it.each(bookingStatuses)('treats %s to the same status as a no-op, not an error', async (status) => {
        const booking = await insertRaw({ status });

        const updated = await updateBooking(booking.code, { status }, 'staff-1');

        expect(updated?.status).toBe(status);
        expect(updated?.statusChangedBy).toBeNull();
      });

      it.each(refusedPairs)('refuses %s -> %s and writes nothing', async (from, to) => {
        const booking = await insertRaw({ status: from });

        const error = await failureOf(updateBooking(booking.code, { status: to, staffNotes: 'Should not be saved.' }, 'staff-1'));

        expect(error).toBeInstanceOf(BookingTransitionError);
        expect((error as BookingTransitionError).code).toBe('INVALID_TRANSITION');
        const stored = await getBookingByCode(booking.code);
        expect(stored?.status).toBe(from);
        expect(stored?.staffNotes).toBe('');
        expect(stored?.statusChangedBy).toBeNull();
      });

      it('lets a notes-only patch through whatever the status is', async () => {
        const booking = await insertRaw({ status: 'cancelled' });

        const updated = await updateBooking(booking.code, { staffNotes: 'Customer changed their mind.' }, 'staff-1');

        expect(updated).toMatchObject({ status: 'cancelled', staffNotes: 'Customer changed their mind.' });
      });
    });

    describe('seat accounting', () => {
      // Departures live under the shared test tour and go with it in afterAll.
      async function insertDeparture(capacity: number, seatsTaken = 0) {
        const [departure] = await getDb()
          .insert(departures)
          .values({ tourId: ids.tour, startDate: '2999-06-01', capacity, seatsTaken, priceCents: 100_000 })
          .returning();
        return departure;
      }

      async function seatsTaken(departureId: string) {
        const [row] = await getDb().select({ seatsTaken: departures.seatsTaken }).from(departures).where(eq(departures.id, departureId));
        return row.seatsTaken;
      }

      /** A booking on `departureId` for `adults + children` people. */
      function party(departureId: string | null, adults: number, children: number, status: BookingStatus = 'new') {
        return insertRaw({ departureId, adults, children, status });
      }

      it('adds adults + children to seats_taken when a booking is confirmed', async () => {
        const departure = await insertDeparture(10);
        const booking = await party(departure.id, 2, 1);

        const updated = await updateBooking(booking.code, { status: 'confirmed' }, 'staff-1');

        expect(updated?.status).toBe('confirmed');
        expect(await seatsTaken(departure.id)).toBe(3);
      });

      it('counts seats when a contacted booking is confirmed', async () => {
        const departure = await insertDeparture(10);
        const booking = await party(departure.id, 2, 0, 'contacted');

        await updateBooking(booking.code, { status: 'confirmed' }, 'staff-1');

        expect(await seatsTaken(departure.id)).toBe(2);
      });

      it('subtracts the same number when a confirmed booking is cancelled', async () => {
        const departure = await insertDeparture(10);
        const booking = await party(departure.id, 2, 1);
        await updateBooking(booking.code, { status: 'confirmed' }, 'staff-1');

        const updated = await updateBooking(booking.code, { status: 'cancelled' }, 'staff-1');

        expect(updated?.status).toBe('cancelled');
        expect(await seatsTaken(departure.id)).toBe(0);
      });

      it('stays balanced over confirm, cancel, reopen and confirm again', async () => {
        const departure = await insertDeparture(10);
        const booking = await party(departure.id, 2, 1);

        await updateBooking(booking.code, { status: 'confirmed' }, 'staff-1');
        await updateBooking(booking.code, { status: 'cancelled' }, 'staff-1');
        await updateBooking(booking.code, { status: 'new' }, 'staff-1');
        expect(await seatsTaken(departure.id)).toBe(0);
        await updateBooking(booking.code, { status: 'confirmed' }, 'staff-1');

        expect(await seatsTaken(departure.id)).toBe(3);
      });

      it('adds up several confirmed bookings and only releases the cancelled one', async () => {
        const departure = await insertDeparture(10);
        const first = await party(departure.id, 2, 0);
        const second = await party(departure.id, 3, 1);
        await updateBooking(first.code, { status: 'confirmed' }, 'staff-1');
        await updateBooking(second.code, { status: 'confirmed' }, 'staff-1');
        expect(await seatsTaken(departure.id)).toBe(6);

        await updateBooking(first.code, { status: 'cancelled' }, 'staff-1');

        expect(await seatsTaken(departure.id)).toBe(4);
      });

      it('does not count seats twice for confirmed -> confirmed', async () => {
        const departure = await insertDeparture(10);
        const booking = await party(departure.id, 2, 1);
        await updateBooking(booking.code, { status: 'confirmed' }, 'staff-1');

        const again = await updateBooking(booking.code, { status: 'confirmed' }, 'staff-2');

        expect(again?.statusChangedBy).toBe('staff-1');
        expect(await seatsTaken(departure.id)).toBe(3);
      });

      it('does not touch seats for contacted or a notes-only patch', async () => {
        const departure = await insertDeparture(10);
        const booking = await party(departure.id, 2, 1);

        await updateBooking(booking.code, { status: 'contacted' }, 'staff-1');
        await updateBooking(booking.code, { staffNotes: 'Phoned.' }, 'staff-1');
        await updateBooking(booking.code, { status: 'cancelled' }, 'staff-1');

        expect(await seatsTaken(departure.id)).toBe(0);
      });

      it('refuses to confirm over capacity with DEPARTURE_FULL and changes nothing', async () => {
        const departure = await insertDeparture(3);
        const booking = await party(departure.id, 3, 1);

        const error = await failureOf(updateBooking(booking.code, { status: 'confirmed', staffNotes: 'Should not be saved.' }, 'staff-1'));

        expect(error).toBeInstanceOf(BookingTransitionError);
        expect((error as BookingTransitionError).code).toBe('DEPARTURE_FULL');
        const stored = await getBookingByCode(booking.code);
        expect(stored).toMatchObject({ status: 'new', staffNotes: '', statusChangedBy: null });
        expect(await seatsTaken(departure.id)).toBe(0);
      });

      it('refuses when the free seats are fewer than the party, and allows an exact fit', async () => {
        const departure = await insertDeparture(4, 1);
        const tooBig = await party(departure.id, 3, 1);
        const fits = await party(departure.id, 2, 1);

        const error = await failureOf(updateBooking(tooBig.code, { status: 'confirmed' }, 'staff-1'));
        expect((error as BookingTransitionError).code).toBe('DEPARTURE_FULL');
        expect(await seatsTaken(departure.id)).toBe(1);

        const updated = await updateBooking(fits.code, { status: 'confirmed' }, 'staff-1');
        expect(updated?.status).toBe('confirmed');
        expect(await seatsTaken(departure.id)).toBe(4);
      });

      it('changes only the status for a booking without a departure', async () => {
        const unrelated = await insertDeparture(10, 2);
        const booking = await party(null, 2, 1);

        const confirmed = await updateBooking(booking.code, { status: 'confirmed' }, 'staff-1');
        const cancelled = await updateBooking(booking.code, { status: 'cancelled' }, 'staff-1');

        expect(confirmed?.status).toBe('confirmed');
        expect(cancelled?.status).toBe('cancelled');
        expect(await seatsTaken(unrelated.id)).toBe(2);
      });

      it('keeps working when the departure was deleted after the booking was made', async () => {
        const departure = await insertDeparture(10);
        const booking = await party(departure.id, 2, 0, 'confirmed');
        await getDb().delete(departures).where(eq(departures.id, departure.id));

        const updated = await updateBooking(booking.code, { status: 'cancelled' }, 'staff-1');

        expect(updated).toMatchObject({ status: 'cancelled', departureId: null });
      });

      it('never lets seats_taken go below 0 when the counter has drifted', async () => {
        // A confirmed party of 3 on a departure that only counts 1 seat: leaving confirmed clamps at 0.
        const departure = await insertDeparture(10, 1);
        const booking = await party(departure.id, 2, 1, 'confirmed');

        const updated = await updateBooking(booking.code, { status: 'cancelled' }, 'staff-1');

        expect(updated?.status).toBe('cancelled');
        expect(await seatsTaken(departure.id)).toBe(0);
      });

      it('lets one of two simultaneous confirmations take the last seats', async () => {
        const departure = await insertDeparture(3);
        const first = await party(departure.id, 2, 0);
        const second = await party(departure.id, 2, 0);

        const results = await Promise.allSettled([
          updateBooking(first.code, { status: 'confirmed' }, 'staff-1'),
          updateBooking(second.code, { status: 'confirmed' }, 'staff-2'),
        ]);

        const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect(rejected[0].reason).toBeInstanceOf(BookingTransitionError);
        expect((rejected[0].reason as BookingTransitionError).code).toBe('DEPARTURE_FULL');
        expect(await seatsTaken(departure.id)).toBe(2);
      });
    });

    it('returns the current row for an empty patch', async () => {
      const booking = await insertRaw();

      const updated = await updateBooking(booking.code, {}, 'staff-1');

      expect(updated?.id).toBe(booking.id);
      expect(updated?.updatedAt.getTime()).toBe(booking.updatedAt.getTime());
    });

    it('returns undefined for an unknown code', async () => {
      expect(await updateBooking('BK-NOPE0000', { status: 'contacted' }, 'staff-1')).toBeUndefined();
      expect(await updateBooking('BK-NOPE0000', {}, 'staff-1')).toBeUndefined();
    });
  });
});

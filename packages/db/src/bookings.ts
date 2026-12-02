import { randomBytes, randomUUID } from 'node:crypto';
import { and, count, desc, eq, getTableColumns, lt, or, sql, type SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { z } from 'zod';
import { getGearByIds } from './catalog.js';
import { getDb } from './client.js';
import {
  bookings,
  departures,
  tours,
  type BookingGearLine,
  type BookingStatus,
} from './schema/index.js';
import type { BookingRequest } from './types.js';

export const BOOKING_PAGE_SIZE = 25;

export const bookingStatuses = ['new', 'contacted', 'confirmed', 'cancelled'] as const satisfies readonly BookingStatus[];

/**
 * Allowed staff status changes (T32). A status absent from a list is not reachable from the key.
 * Setting a booking to the status it already has is not a transition: it is a no-op.
 * Mirrored by `apps/admin/src/lib/bookings.ts` for the SPA, which cannot import this module.
 */
export const BOOKING_TRANSITIONS: Readonly<Record<BookingStatus, readonly BookingStatus[]>> = {
  new: ['contacted', 'confirmed', 'cancelled'],
  contacted: ['confirmed', 'cancelled'],
  confirmed: ['cancelled'],
  cancelled: ['new'],
};

export type BookingTransitionErrorCode = 'INVALID_TRANSITION' | 'DEPARTURE_FULL';

/**
 * A status change `updateBooking` refuses. Both codes mean HTTP 409 and nothing was written.
 * - `INVALID_TRANSITION`: the change is not in `BOOKING_TRANSITIONS`, or another change got there first.
 * - `DEPARTURE_FULL`: confirming would push the departure's `seats_taken` above its capacity.
 */
export class BookingTransitionError extends Error {
  constructor(
    readonly code: BookingTransitionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'BookingTransitionError';
  }
}

/** Input the database layer can reject: an unknown or unpublished tour, a wrong departure, unavailable gear. */
export class BookingInputError extends Error {
  readonly code = 'BOOKING_INVALID';

  constructor(
    /** Field path (dotted, e.g. "gear.2") to a message that is safe to show the customer. */
    readonly fields: Record<string, string>,
  ) {
    super('Booking input is invalid.');
    this.name = 'BookingInputError';
  }
}

// No 0/O or 1/I, so codes read cleanly over the phone. Same alphabet as order codes.
const codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function bookingCode() {
  return 'BK-' + Array.from(randomBytes(8), (byte) => codeAlphabet[byte % codeAlphabet.length]).join('');
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Stores a booking request. The tour name and the gear names and prices are read from the database, never
 * from the caller. Seat availability is not checked here (T32 owns seat logic).
 */
export async function createBooking(input: BookingRequest) {
  const db = getDb();
  const fields: Record<string, string> = {};

  let tour: { id: string; nameEn: string } | undefined;
  if (input.tourSlug !== undefined) {
    [tour] = await db
      .select({ id: tours.id, nameEn: tours.nameEn })
      .from(tours)
      .where(and(eq(tours.slug, input.tourSlug), eq(tours.status, 'published')));
    if (!tour) fields.tourSlug = 'This tour is not available.';
  }

  let departureId: string | undefined;
  if (input.departureId !== undefined) {
    if (input.tourSlug === undefined) {
      fields.departureId = 'Choose a tour for this departure.';
    } else if (tour) {
      const valid = uuidPattern.test(input.departureId);
      const [departure] = valid
        ? await db
            .select({ id: departures.id })
            .from(departures)
            .where(
              and(
                eq(departures.id, input.departureId),
                eq(departures.tourId, tour.id),
                sql`${departures.startDate} >= current_date`,
              ),
            )
        : [];
      if (departure) departureId = departure.id;
      else fields.departureId = 'This departure is not available.';
    }
  }

  const gearRows = await getGearByIds(input.gear.map((line) => line.id));
  const gearById = new Map(gearRows.map((row) => [row.id, row]));
  const gear: BookingGearLine[] = [];
  input.gear.forEach((line, index) => {
    const row = gearById.get(line.id);
    if (!row || !row.active) {
      fields[`gear.${index}`] = 'This item is no longer available.';
      return;
    }
    gear.push({ gearId: row.id, name: row.name, quantity: line.quantity, unitPriceCents: row.priceCents });
  });

  if (Object.keys(fields).length > 0) throw new BookingInputError(fields);

  const [booking] = await db
    .insert(bookings)
    .values({
      id: randomUUID(),
      code: bookingCode(),
      direction: input.direction,
      tourId: tour?.id,
      tourName: tour?.nameEn,
      departureId,
      destination: input.destination,
      dateFrom: input.dateFrom,
      dateTo: input.dateTo,
      datesFlexible: input.datesFlexible,
      adults: input.adults,
      children: input.children,
      interests: input.interests,
      dietary: input.dietary,
      dietaryOther: input.dietaryOther ?? '',
      notes: input.notes,
      gift: input.gift,
      contactName: input.contact.name,
      contactEmail: input.contact.email,
      contactPhone: input.contact.phone,
      preferredChannel: input.preferredChannel,
      gear,
    })
    .returning();
  return booking;
}

type BookingCursor = { createdAt: string; id: string };

function parseBookingCursor(cursor: string): BookingCursor | undefined {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as BookingCursor).createdAt !== 'string' ||
      Number.isNaN(Date.parse((parsed as BookingCursor).createdAt)) ||
      typeof (parsed as BookingCursor).id !== 'string' ||
      !uuidPattern.test((parsed as BookingCursor).id)
    ) {
      return undefined;
    }
    return parsed as BookingCursor;
  } catch {
    return undefined;
  }
}

function encodeBookingCursor(cursor: BookingCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export const bookingListQuerySchema = z.object({
  status: z.enum(bookingStatuses).optional(),
  cursor: z.string().refine((value) => parseBookingCursor(value) !== undefined, 'Invalid cursor.').optional(),
});

export const bookingUpdateSchema = z.object({
  status: z.enum(bookingStatuses).optional(),
  staffNotes: z.string().max(5000).optional(),
});

export type BookingListQuery = z.output<typeof bookingListQuerySchema>;
export type BookingUpdate = z.output<typeof bookingUpdateSchema>;
export type BookingCounts = { all: number } & Record<BookingStatus, number>;

/** Newest first, 25 per page, keyset-paginated like `listOrders`. */
export async function listBookings({ status, cursor }: BookingListQuery = {}) {
  const conditions: SQL[] = [];
  if (status) conditions.push(eq(bookings.status, status));
  if (cursor) {
    const decoded = parseBookingCursor(cursor);
    // Routes reject malformed cursors through bookingListQuerySchema. Keep direct callers safe too.
    if (!decoded) throw new Error('Invalid booking cursor.');
    // Compare the preserved database timestamp text, rather than a JS Date that would lose microseconds.
    conditions.push(
      or(
        sql`${bookings.createdAt} < ${decoded.createdAt}::timestamptz`,
        and(sql`${bookings.createdAt} = ${decoded.createdAt}::timestamptz`, lt(bookings.id, decoded.id)),
      )!,
    );
  }

  const rows = await getDb()
    .select({
      ...getTableColumns(bookings),
      cursorCreatedAt: sql<string>`${bookings.createdAt}::text`,
    })
    .from(bookings)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(bookings.createdAt), desc(bookings.id))
    .limit(BOOKING_PAGE_SIZE + 1);

  const hasMore = rows.length > BOOKING_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, BOOKING_PAGE_SIZE) : rows;
  const last = page.at(-1);
  const items = page.map(({ cursorCreatedAt: _cursorCreatedAt, ...item }) => item);
  return {
    items,
    nextCursor: hasMore && last ? encodeBookingCursor({ createdAt: last.cursorCreatedAt, id: last.id }) : null,
  };
}

export async function countBookingsByStatus(): Promise<BookingCounts> {
  const rows = await getDb().select({ status: bookings.status, count: count() }).from(bookings).groupBy(bookings.status);
  const counts: BookingCounts = { all: 0, new: 0, contacted: 0, confirmed: 0, cancelled: 0 };
  for (const row of rows) {
    counts[row.status] = row.count;
    counts.all += row.count;
  }
  return counts;
}

export async function getBookingByCode(code: string): Promise<typeof bookings.$inferSelect | undefined> {
  const [booking] = await getDb().select().from(bookings).where(eq(bookings.code, code));
  return booking;
}

/**
 * Staff update of status and notes. Returns undefined for an unknown code.
 *
 * Contract (T32):
 * - A real status change must be in `BOOKING_TRANSITIONS`, otherwise it throws `BookingTransitionError('INVALID_TRANSITION')`
 *   and writes nothing. A status equal to the current one is a no-op (no error, no seat change, trail untouched).
 * - `status_changed_at` and `status_changed_by` move only on a real change; a notes-only patch leaves them alone.
 * - With a `departure_id`, entering `confirmed` adds `adults + children` to the departure's `seats_taken` and leaving
 *   `confirmed` subtracts it (never below 0), in the same transaction as the status change. If entering `confirmed`
 *   would exceed capacity it throws `BookingTransitionError('DEPARTURE_FULL')` and the booking stays as it was.
 * - A booking without a departure (never set, or the departure was deleted) changes status only.
 */
export async function updateBooking(code: string, patch: BookingUpdate, userId: string) {
  const current = await getBookingByCode(code);
  if (!current) return undefined;

  const target = patch.status;
  const db = getDb();

  // No real status change: notes only. The status column is left out of the UPDATE on purpose, so a change
  // that lands between the read and the write can neither be overwritten nor skip the seat accounting.
  if (target === undefined || target === current.status) {
    if (patch.staffNotes === undefined) return current;
    const [booking] = await db
      .update(bookings)
      .set({ staffNotes: patch.staffNotes })
      .where(eq(bookings.code, code))
      .returning();
    return booking;
  }

  const from = current.status;
  if (!BOOKING_TRANSITIONS[from].includes(target)) {
    throw new BookingTransitionError('INVALID_TRANSITION', `A ${from} booking cannot become ${target}.`);
  }

  const statements: BookingBatch = [
    db
      .update(bookings)
      .set({
        status: target,
        statusChangedAt: sql`now()`,
        statusChangedBy: userId,
        ...(patch.staffNotes !== undefined ? { staffNotes: patch.staffNotes } : {}),
      })
      .where(and(eq(bookings.code, code), eq(bookings.status, from)))
      .returning(),
  ];

  // Seats move only when the booking enters or leaves `confirmed`, and only while its departure still exists.
  const entering = target === 'confirmed';
  const leaving = from === 'confirmed';
  if (current.departureId && (entering || leaving)) {
    const party = current.adults + current.children;
    // The EXISTS subquery locks the booking row and re-checks its status under that lock. If a concurrent change
    // commits first, this statement and the booking UPDATE above both match nothing.
    statements.unshift(
      db
        .update(departures)
        .set({
          seatsTaken: entering
            ? sql`${departures.seatsTaken} + ${party}`
            : sql`greatest(${departures.seatsTaken} - ${party}, 0)`,
        })
        .where(
          and(
            eq(departures.id, current.departureId),
            sql`exists (select 1 from ${bookings} where ${bookings.code} = ${code} and ${bookings.status} = ${from} for update)`,
          ),
        ),
    );
  }

  let results: unknown[];
  try {
    results = await db.batch(statements);
  } catch (error) {
    // departures_seats_taken_check (seats_taken between 0 and capacity) rolled the whole batch back.
    if (entering && namesSeatsCheck(error)) {
      throw new BookingTransitionError('DEPARTURE_FULL', 'This departure does not have enough free seats.');
    }
    throw error;
  }

  const [booking] = results.at(-1) as Array<typeof bookings.$inferSelect>;
  if (booking) return booking;

  // Another change got there first. Say what the booking is now.
  const latest = await getBookingByCode(code);
  if (!latest) return undefined;
  throw new BookingTransitionError('INVALID_TRANSITION', `The booking is now ${latest.status}. Reload and try again.`);
}

type BookingBatch = [BatchItem<'pg'>, ...BatchItem<'pg'>[]];

/** True when the error, or anything in its cause chain, is the departures seats check failing. */
function namesSeatsCheck(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current && depth < 5; depth++) {
    if (typeof current !== 'object') return false;
    const { constraint, message, cause } = current as { constraint?: unknown; message?: unknown; cause?: unknown };
    if (constraint === 'departures_seats_taken_check') return true;
    if (typeof message === 'string' && message.includes('departures_seats_taken_check')) return true;
    current = cause;
  }
  return false;
}

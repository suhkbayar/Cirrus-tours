import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import { getDb } from './client.js';
import { bookings, departures, orders, reviews, tours } from './schema/index.js';

const DASHBOARD_TIME_ZONE = 'Asia/Ulaanbaatar';
const DAY_MS = 24 * 60 * 60 * 1000;

export type DashboardKpi = {
  key: 'newBookings' | 'ordersPending' | 'revenue' | 'reviewsPending';
  label: string;
  value: number;
  delta: string;
};

export type DashboardBooking = {
  code: string;
  name: string;
  country: string | null;
  tour: string;
  date: string | null;
  partySize: number;
  receivedAt: Date;
};

export type DashboardReview = {
  id: string;
  name: string;
  countryCode: string | null;
  rating: number;
  text: string;
  tourName: string | null;
  tripMonth: string | null;
  createdAt: Date;
};

export type DashboardDeparture = {
  id: string;
  tourName: string;
  date: string;
  seatsTaken: number;
  capacity: number;
};

export type AdminDashboard = {
  kpis: DashboardKpi[];
  newBookings: DashboardBooking[];
  pendingReviews: DashboardReview[];
  nextDepartures: DashboardDeparture[];
};

export type AdminBadges = {
  bookingsNew: number;
  ordersPending: number;
  reviewsPending: number;
};

type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const localPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: DASHBOARD_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function localParts(date: Date): LocalParts {
  const values = Object.fromEntries(
    localPartsFormatter
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<keyof LocalParts, number>;
  return values;
}

/** Converts a local wall-clock time in Asia/Ulaanbaatar to its UTC instant. */
function ulaanbaatarInstant(parts: LocalParts): Date {
  const target = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  let candidate = target;

  // A second pass also handles a timezone offset transition near the target date.
  for (let pass = 0; pass < 2; pass += 1) {
    const seen = localParts(new Date(candidate));
    const seenAsUtc = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute, seen.second);
    candidate -= seenAsUtc - target;
  }
  return new Date(candidate);
}

export type DashboardDateRanges = {
  now: Date;
  currentSevenDaysStart: Date;
  previousSevenDaysStart: Date;
  monthStart: Date;
  today: string;
  monthLabel: string;
};

/** Rolling booking windows plus the current Ulaanbaatar calendar month and day. */
export function dashboardDateRanges(now: Date): DashboardDateRanges {
  const parts = localParts(now);
  const monthStart = ulaanbaatarInstant({ ...parts, day: 1, hour: 0, minute: 0, second: 0 });
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    now,
    currentSevenDaysStart: new Date(now.getTime() - 7 * DAY_MS),
    previousSevenDaysStart: new Date(now.getTime() - 14 * DAY_MS),
    monthStart,
    today: `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`,
    monthLabel: new Intl.DateTimeFormat('en-US', { timeZone: DASHBOARD_TIME_ZONE, month: 'long' }).format(now),
  };
}

type DashboardKpiInput = {
  newBookings: number;
  previousNewBookings: number;
  ordersPending: number;
  revenueCents: number;
  reviewsPending: number;
  monthLabel: string;
};

function bookingDelta(current: number, previous: number): string {
  const difference = current - previous;
  if (difference === 0) return 'Same as previous 7 days';
  return `${difference > 0 ? '+' : '−'}${Math.abs(difference)} vs previous 7 days`;
}

/** Pure KPI presentation maths, kept separate from the four database statements. */
export function buildDashboardKpis(input: DashboardKpiInput): DashboardKpi[] {
  return [
    {
      key: 'newBookings',
      label: 'New bookings',
      value: input.newBookings,
      delta: bookingDelta(input.newBookings, input.previousNewBookings),
    },
    {
      key: 'ordersPending',
      label: 'Awaiting payment',
      value: input.ordersPending,
      delta: input.ordersPending === 1 ? '1 order needs attention' : `${input.ordersPending} orders need attention`,
    },
    {
      key: 'revenue',
      label: `Revenue, ${input.monthLabel}`,
      value: input.revenueCents,
      delta: 'Paid and fulfilled orders',
    },
    {
      key: 'reviewsPending',
      label: 'Reviews to moderate',
      value: input.reviewsPending,
      delta: input.reviewsPending === 0 ? 'All caught up' : 'Waiting for moderation',
    },
  ];
}

export function buildAdminBadges(input: {
  bookingsNew: number | string;
  ordersPending: number | string;
  reviewsPending: number | string;
}): AdminBadges {
  return {
    bookingsNew: Number(input.bookingsNew),
    ordersPending: Number(input.ordersPending),
    reviewsPending: Number(input.reviewsPending),
  };
}

/** Dashboard data in exactly four concurrent statements. */
export async function getAdminDashboard(now: Date = new Date()): Promise<AdminDashboard> {
  const db = getDb();
  const ranges = dashboardDateRanges(now);

  const bookingCounts = db.$with('dashboard_booking_counts').as(
    db
      .select({
        currentCount:
          sql<number>`count(*) filter (where ${bookings.createdAt} >= ${ranges.currentSevenDaysStart} and ${bookings.createdAt} < ${ranges.now})::int`.as(
            'current_count',
          ),
        previousCount:
          sql<number>`count(*) filter (where ${bookings.createdAt} >= ${ranges.previousSevenDaysStart} and ${bookings.createdAt} < ${ranges.currentSevenDaysStart})::int`.as(
            'previous_count',
          ),
      })
      .from(bookings),
  );

  const recentBookings = db.$with('dashboard_recent_bookings').as(
    db
      .select({
        code: bookings.code,
        name: bookings.contactName,
        country:
          sql<string | null>`case when ${bookings.direction} = 'outbound' then ${bookings.destination} else null end`.as(
            'country',
          ),
        tour:
          sql<string>`coalesce(${bookings.tourName}, ${bookings.destination}, 'Custom trip')`.as('tour'),
        date: sql<string | null>`coalesce(${bookings.dateFrom}, ${departures.startDate})`.as('date'),
        partySize: sql<number>`(${bookings.adults} + ${bookings.children})::int`.as('party_size'),
        receivedAt: bookings.createdAt,
      })
      .from(bookings)
      .leftJoin(departures, eq(departures.id, bookings.departureId))
      .where(eq(bookings.status, 'new'))
      .orderBy(desc(bookings.createdAt), desc(bookings.id))
      .limit(5),
  );

  const bookingQuery = db
    .with(bookingCounts, recentBookings)
    .select({
      currentCount: bookingCounts.currentCount,
      previousCount: bookingCounts.previousCount,
      code: recentBookings.code,
      name: recentBookings.name,
      country: recentBookings.country,
      tour: recentBookings.tour,
      date: recentBookings.date,
      partySize: recentBookings.partySize,
      receivedAt: recentBookings.receivedAt,
    })
    .from(bookingCounts)
    .leftJoin(recentBookings, sql`true`)
    .orderBy(desc(recentBookings.receivedAt));

  const orderQuery = db
    .select({
      pending:
        sql<number>`count(*) filter (where ${orders.status} = 'pending_payment')::int`,
      revenueCents:
        sql<number>`coalesce(sum(${orders.totalCents}) filter (where ${orders.status} in ('paid', 'fulfilled') and ${orders.createdAt} >= ${ranges.monthStart} and ${orders.createdAt} < ${ranges.now}), 0)::double precision`,
    })
    .from(orders);

  const reviewQuery = db
    .select({
      id: reviews.id,
      name: reviews.name,
      countryCode: reviews.countryCode,
      rating: reviews.rating,
      text: reviews.text,
      tourName: tours.nameEn,
      tripMonth: reviews.tripMonth,
      createdAt: reviews.createdAt,
      pendingCount: sql<number>`count(*) over()::int`,
    })
    .from(reviews)
    .leftJoin(tours, eq(tours.id, reviews.tourId))
    .where(eq(reviews.status, 'pending'))
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
    .limit(3);

  const departureQuery = db
    .select({
      id: departures.id,
      tourName: tours.nameEn,
      date: departures.startDate,
      seatsTaken: departures.seatsTaken,
      capacity: departures.capacity,
    })
    .from(departures)
    .innerJoin(tours, and(eq(tours.id, departures.tourId), eq(tours.status, 'published')))
    .where(gte(departures.startDate, ranges.today))
    .orderBy(asc(departures.startDate), asc(departures.id))
    .limit(5);

  const [bookingRows, [orderSummary], reviewRows, nextDepartures] = await Promise.all([
    bookingQuery,
    orderQuery,
    reviewQuery,
    departureQuery,
  ]);

  const bookingSummary = bookingRows[0];
  const newBookings: DashboardBooking[] = [];
  for (const row of bookingRows) {
    if (!row.code || !row.name || !row.tour || !row.receivedAt || row.partySize === null) continue;
    newBookings.push({
      code: row.code,
      name: row.name,
      country: row.country,
      tour: row.tour,
      date: row.date,
      partySize: row.partySize,
      receivedAt: row.receivedAt,
    });
  }

  const reviewsPending = reviewRows[0]?.pendingCount ?? 0;
  return {
    kpis: buildDashboardKpis({
      newBookings: bookingSummary?.currentCount ?? 0,
      previousNewBookings: bookingSummary?.previousCount ?? 0,
      ordersPending: orderSummary?.pending ?? 0,
      revenueCents: orderSummary?.revenueCents ?? 0,
      reviewsPending,
      monthLabel: ranges.monthLabel,
    }),
    newBookings,
    pendingReviews: reviewRows.map(({ pendingCount: _pendingCount, ...review }) => review),
    nextDepartures,
  };
}

/** Counts used by the persistent sidebar, fetched in one statement. */
export async function getAdminBadges(): Promise<AdminBadges> {
  const [row] = await getDb()
    .select({
      bookingsNew: sql<number>`count(*) filter (where ${bookings.status} = 'new')::int`,
      ordersPending:
        sql<number>`(select count(*)::int from ${orders} where ${orders.status} = 'pending_payment')`,
      reviewsPending:
        sql<number>`(select count(*)::int from ${reviews} where ${reviews.status} = 'pending')`,
    })
    .from(bookings);

  return buildAdminBadges(row ?? { bookingsNew: 0, ordersPending: 0, reviewsPending: 0 });
}

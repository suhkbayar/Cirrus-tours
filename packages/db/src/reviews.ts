import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, getTableColumns, inArray, lt, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from './client.js';
import { reviews, tours, type ReviewStatus } from './schema/index.js';
import type { PublicReviewDTO, ReviewListDTO, ReviewRequest, TourRatingDTO } from './types.js';

export const REVIEW_PAGE_SIZE = 10;
export const REVIEW_MAX_PAGE_SIZE = 50;
export const ADMIN_REVIEW_PAGE_SIZE = 25;

const reviewStatuses = ['pending', 'approved', 'hidden'] as const satisfies readonly ReviewStatus[];

export const adminReviewListQuerySchema = z.object({
  status: z.enum(reviewStatuses).optional(),
  cursor: z.string().refine((value) => parseReviewCursor(value) !== undefined, 'Invalid cursor.').optional(),
});

export const reviewStatusUpdateSchema = z.object({ status: z.enum(reviewStatuses) });

export type AdminReviewListQuery = z.output<typeof adminReviewListQuerySchema>;
export type ReviewCounts = Record<ReviewStatus, number>;

export class ReviewModerationError extends Error {
  readonly code = 'REVIEW_NOT_FOUND';

  constructor() {
    super('Review not found.');
    this.name = 'ReviewModerationError';
  }
}

/** Input the database layer can reject: an unknown or unpublished tour. */
export class ReviewInputError extends Error {
  readonly code = 'REVIEW_INVALID';

  constructor(
    /** Field name to a message that is safe to show the customer. */
    readonly fields: Record<string, string>,
  ) {
    super('Review input is invalid.');
    this.name = 'ReviewInputError';
  }
}

/**
 * Average rating to 1 decimal, rounded half up, in integer maths so 4.25 is 4.3 and never 4.2 through float noise.
 * Needs count >= 1.
 */
export function ratingFromTotals(sum: number, count: number): number {
  return Math.floor((sum * 20 + count) / (2 * count)) / 10;
}

/**
 * Rating of every tour that has approved reviews, from one aggregate query. Tours without approved reviews
 * are absent. Pass `tourIds` to limit the query.
 */
export async function getTourRatings(tourIds?: string[]): Promise<Record<string, TourRatingDTO>> {
  if (tourIds && tourIds.length === 0) return {};
  const conditions: SQL[] = [eq(reviews.status, 'approved'), sql`${reviews.tourId} is not null`];
  if (tourIds) conditions.push(inArray(reviews.tourId, tourIds));

  const rows = await getDb()
    .select({
      tourId: reviews.tourId,
      total: sql<number>`sum(${reviews.rating})::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(reviews)
    .where(and(...conditions))
    .groupBy(reviews.tourId);

  const ratings: Record<string, TourRatingDTO> = {};
  for (const row of rows) {
    if (row.tourId) ratings[row.tourId] = { average: ratingFromTotals(row.total, row.count), count: row.count };
  }
  return ratings;
}

/** Stores a review as `pending`. The tour, when given, must be published. */
export async function createReview(input: ReviewRequest) {
  const db = getDb();

  let tourId: string | undefined;
  if (input.tourSlug !== undefined) {
    const [tour] = await db
      .select({ id: tours.id })
      .from(tours)
      .where(and(eq(tours.slug, input.tourSlug), eq(tours.status, 'published')));
    if (!tour) throw new ReviewInputError({ tourSlug: 'This tour is not available.' });
    tourId = tour.id;
  }

  const [review] = await db
    .insert(reviews)
    .values({
      id: randomUUID(),
      tourId,
      name: input.name,
      countryCode: input.countryCode,
      rating: input.rating,
      text: input.text,
      tripMonth: input.tripMonth,
      email: input.email,
      status: 'pending',
    })
    .returning();
  return review;
}

type ReviewCursor = { createdAt: string; id: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns undefined for anything that is not a cursor made by a review list query. */
export function parseReviewCursor(cursor: string): ReviewCursor | undefined {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as ReviewCursor).createdAt !== 'string' ||
      Number.isNaN(Date.parse((parsed as ReviewCursor).createdAt)) ||
      typeof (parsed as ReviewCursor).id !== 'string' ||
      !uuidPattern.test((parsed as ReviewCursor).id)
    ) {
      return undefined;
    }
    const { createdAt, id } = parsed as ReviewCursor;
    return { createdAt, id };
  } catch {
    return undefined;
  }
}

function encodeReviewCursor(cursor: ReviewCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

/** Full review rows for staff moderation, newest first. Unlike the public list this intentionally includes email. */
export async function listAdminReviews({ status, cursor }: AdminReviewListQuery = {}) {
  const conditions: SQL[] = [];
  if (status) conditions.push(eq(reviews.status, status));
  if (cursor) {
    const decoded = parseReviewCursor(cursor);
    if (!decoded) throw new Error('Invalid review cursor.');
    conditions.push(
      or(
        sql`${reviews.createdAt} < ${decoded.createdAt}::timestamptz`,
        and(sql`${reviews.createdAt} = ${decoded.createdAt}::timestamptz`, lt(reviews.id, decoded.id)),
      )!,
    );
  }

  const rows = await getDb()
    .select({
      ...getTableColumns(reviews),
      tourName: tours.nameEn,
      cursorCreatedAt: sql<string>`${reviews.createdAt}::text`,
    })
    .from(reviews)
    .leftJoin(tours, eq(tours.id, reviews.tourId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
    .limit(ADMIN_REVIEW_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_REVIEW_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, ADMIN_REVIEW_PAGE_SIZE) : rows;
  const last = page.at(-1);
  return {
    items: page.map(({ cursorCreatedAt: _cursorCreatedAt, ...item }) => item),
    nextCursor: hasMore && last ? encodeReviewCursor({ createdAt: last.cursorCreatedAt, id: last.id }) : null,
  };
}

export async function countReviewsByStatus(): Promise<ReviewCounts> {
  const rows = await getDb().select({ status: reviews.status, count: count() }).from(reviews).groupBy(reviews.status);
  const counts: ReviewCounts = { pending: 0, approved: 0, hidden: 0 };
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

/** Sets a review's moderation status and records who made the change. */
export async function setReviewStatus(id: string, status: ReviewStatus, userId: string) {
  if (!uuidPattern.test(id)) throw new ReviewModerationError();
  const [review] = await getDb()
    .update(reviews)
    .set({ status, moderatedAt: new Date(), moderatedBy: userId })
    .where(eq(reviews.id, id))
    .returning();
  if (!review) throw new ReviewModerationError();
  return review;
}

/** Approves every review that is both pending and five-star, leaving every other row untouched. */
export async function approvePendingFiveStarReviews(userId: string): Promise<number> {
  const updated = await getDb()
    .update(reviews)
    .set({ status: 'approved', moderatedAt: new Date(), moderatedBy: userId })
    .where(and(eq(reviews.status, 'pending'), eq(reviews.rating, 5)))
    .returning({ id: reviews.id });
  return updated.length;
}

export type ListApprovedReviewsQuery = {
  /** Only reviews of this published tour. An unknown or unpublished slug gives an empty list. */
  tourSlug?: string;
  /** Clamped to 1..50. */
  limit?: number;
  cursor?: string;
};

/**
 * Approved reviews, newest first, keyset-paginated. The columns are named one by one so `email`, `status` and
 * the moderation fields can never reach a caller. A review of an unpublished tour shows `tourSlug: null`.
 */
export async function listApprovedReviews({
  tourSlug,
  limit = REVIEW_PAGE_SIZE,
  cursor,
}: ListApprovedReviewsQuery = {}): Promise<ReviewListDTO> {
  const pageSize = Math.min(REVIEW_MAX_PAGE_SIZE, Math.max(1, Math.trunc(limit) || REVIEW_PAGE_SIZE));

  const conditions: SQL[] = [eq(reviews.status, 'approved')];
  if (tourSlug !== undefined) conditions.push(eq(tours.slug, tourSlug));
  if (cursor !== undefined) {
    const decoded = parseReviewCursor(cursor);
    // Routes reject malformed cursors first. Keep direct callers safe too.
    if (!decoded) throw new Error('Invalid review cursor.');
    // Compare the preserved database timestamp text, rather than a JS Date that would lose microseconds.
    conditions.push(
      or(
        sql`${reviews.createdAt} < ${decoded.createdAt}::timestamptz`,
        and(sql`${reviews.createdAt} = ${decoded.createdAt}::timestamptz`, lt(reviews.id, decoded.id)),
      )!,
    );
  }

  const rows = await getDb()
    .select({
      id: reviews.id,
      tourSlug: tours.slug,
      tourName: tours.nameEn,
      name: reviews.name,
      countryCode: reviews.countryCode,
      rating: reviews.rating,
      text: reviews.text,
      tripMonth: reviews.tripMonth,
      createdAt: reviews.createdAt,
      cursorCreatedAt: sql<string>`${reviews.createdAt}::text`,
    })
    .from(reviews)
    // `published` in the ON clause: a draft tour's slug and name never leak, the review just shows no tour.
    .leftJoin(tours, and(eq(tours.id, reviews.tourId), eq(tours.status, 'published')))
    .where(and(...conditions))
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
    .limit(pageSize + 1);

  const hasMore = rows.length > pageSize;
  const page = hasMore ? rows.slice(0, pageSize) : rows;
  const last = page.at(-1);
  return {
    reviews: page.map(
      (row): PublicReviewDTO => ({
        id: row.id,
        tourSlug: row.tourSlug,
        tourName: row.tourName,
        name: row.name,
        countryCode: row.countryCode,
        rating: row.rating,
        text: row.text,
        tripMonth: row.tripMonth,
        createdAt: row.createdAt.toISOString(),
      }),
    ),
    nextCursor: hasMore && last ? encodeReviewCursor({ createdAt: last.cursorCreatedAt, id: last.id }) : null,
  };
}

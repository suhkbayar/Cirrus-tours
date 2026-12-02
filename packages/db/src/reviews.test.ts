import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from './client.js';
import { listPublishedTours } from './catalog.js';
import {
  approvePendingFiveStarReviews,
  createReview,
  getTourRatings,
  listApprovedReviews,
  parseReviewCursor,
  ratingFromTotals,
  ReviewInputError,
  setReviewStatus,
} from './reviews.js';
import { reviews, tours, type NewReview } from './schema/index.js';
import { describeDb, uniqueEmail } from './test/db.js';
import type { ReviewRequest } from './types.js';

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

describe('ratingFromTotals', () => {
  it('rounds half up to one decimal', () => {
    expect(ratingFromTotals(17, 4)).toBe(4.3); // 4.25
    expect(ratingFromTotals(5 + 4 + 4, 3)).toBe(4.3); // 4.333…
    expect(ratingFromTotals(13, 3)).toBe(4.3);
    expect(ratingFromTotals(29, 6)).toBe(4.8); // 4.8333…
    expect(ratingFromTotals(4, 1)).toBe(4);
    expect(ratingFromTotals(9, 2)).toBe(4.5);
    expect(ratingFromTotals(1, 1)).toBe(1);
    expect(ratingFromTotals(5, 1)).toBe(5);
    expect(ratingFromTotals(101, 100)).toBe(1); // 1.01
    expect(ratingFromTotals(449, 100)).toBe(4.5); // 4.49 rounds to 4.5
  });
});

describe('parseReviewCursor', () => {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

  it('accepts a cursor with a timestamp and a uuid', () => {
    const cursor = { createdAt: '2026-11-01 10:00:00.123456+00', id: randomUUID() };
    expect(parseReviewCursor(encode(cursor))).toEqual(cursor);
  });

  it('rejects anything else', () => {
    expect(parseReviewCursor('not a cursor')).toBeUndefined();
    expect(parseReviewCursor(encode({ createdAt: 'nope', id: randomUUID() }))).toBeUndefined();
    expect(parseReviewCursor(encode({ createdAt: '2026-11-01T10:00:00Z', id: 'x' }))).toBeUndefined();
    expect(parseReviewCursor(encode(null))).toBeUndefined();
  });
});

describeDb('reviews', () => {
  const run = randomUUID().slice(0, 8);
  // Only what this run created is ever deleted: by id, plus by the unique emails it generated.
  const reviewIds: string[] = [];
  const tourIds: string[] = [];
  const slugs = { published: `test-t50-${run}-published`, draft: `test-t50-${run}-draft`, empty: `test-t50-${run}-empty` };
  const ids = { published: '', draft: '', empty: '' };
  const longText = 'A lovely trip with a great guide and good food.';

  async function insertTour(slug: string, status: 'draft' | 'published') {
    const [tour] = await getDb()
      .insert(tours)
      .values({
        slug,
        status,
        region: 'gobi',
        days: 3,
        seasons: ['summer'],
        nameEn: `Test T50 ${slug}`,
        typeEn: 'Test type',
        timingEn: 'Test timing',
        introductionEn: 'Test introduction',
      })
      .returning();
    tourIds.push(tour.id);
    return tour;
  }

  /** Inserts a review directly, so tests can pick the status and the time. */
  async function insertReview(values: Partial<NewReview> & { status: NewReview['status'] }) {
    const [row] = await getDb()
      .insert(reviews)
      .values({ name: 'Test Traveller', rating: 5, text: longText, ...values })
      .returning();
    reviewIds.push(row.id);
    return row;
  }

  function request(overrides: Partial<ReviewRequest> = {}): ReviewRequest {
    return { tourSlug: slugs.published, name: 'Test Traveller', rating: 4, text: longText, ...overrides };
  }

  beforeAll(async () => {
    ids.published = (await insertTour(slugs.published, 'published')).id;
    ids.draft = (await insertTour(slugs.draft, 'draft')).id;
    ids.empty = (await insertTour(slugs.empty, 'published')).id;
  });

  afterEach(async () => {
    if (reviewIds.length > 0) await getDb().delete(reviews).where(inArray(reviews.id, reviewIds));
    reviewIds.length = 0;
  });

  afterAll(async () => {
    if (tourIds.length > 0) await getDb().delete(tours).where(inArray(tours.id, tourIds));
  });

  it('createReview stores a pending review, with the private email', async () => {
    const email = uniqueEmail();
    const review = await createReview(request({ email, countryCode: 'DE', tripMonth: '2026-08' }));
    reviewIds.push(review.id);
    expect(review).toMatchObject({
      status: 'pending',
      tourId: ids.published,
      rating: 4,
      email,
      countryCode: 'DE',
      tripMonth: '2026-08',
      moderatedAt: null,
      moderatedBy: null,
    });
  });

  it('createReview accepts a general review without a tour', async () => {
    const review = await createReview(request({ tourSlug: undefined }));
    reviewIds.push(review.id);
    expect(review.tourId).toBeNull();
  });

  it('createReview rejects an unknown or draft tour with a ReviewInputError', async () => {
    for (const tourSlug of [slugs.draft, `test-t50-${run}-missing`]) {
      const error = await failureOf(createReview(request({ tourSlug })));
      expect(error).toBeInstanceOf(ReviewInputError);
      expect((error as ReviewInputError).fields).toEqual({ tourSlug: 'This tour is not available.' });
    }
  });

  it('the public list holds approved reviews only and never email or status', async () => {
    const approved = await insertReview({ tourId: ids.published, status: 'approved', email: uniqueEmail() });
    await insertReview({ tourId: ids.published, status: 'pending', text: 'Pending review text, long enough.' });
    await insertReview({ tourId: ids.published, status: 'hidden', text: 'Hidden review text, long enough.' });

    const { reviews: list } = await listApprovedReviews({ tourSlug: slugs.published });
    expect(list.map((review) => review.id)).toEqual([approved.id]);
    expect(Object.keys(list[0]).sort()).toEqual(
      ['countryCode', 'createdAt', 'id', 'name', 'rating', 'text', 'tourName', 'tourSlug', 'tripMonth'].sort(),
    );
    expect(JSON.stringify(list)).not.toContain('@');
  });

  it('filters by tour slug and hides an unpublished tour', async () => {
    const onPublished = await insertReview({ tourId: ids.published, status: 'approved' });
    const onDraft = await insertReview({ tourId: ids.draft, status: 'approved', text: 'A review of a draft tour, long enough.' });

    const filtered = await listApprovedReviews({ tourSlug: slugs.published });
    expect(filtered.reviews.map((review) => review.id)).toEqual([onPublished.id]);
    expect(filtered.reviews[0]).toMatchObject({ tourSlug: slugs.published, tourName: `Test T50 ${slugs.published}` });

    expect((await listApprovedReviews({ tourSlug: slugs.draft })).reviews).toEqual([]);
    expect((await listApprovedReviews({ tourSlug: `test-t50-${run}-missing` })).reviews).toEqual([]);

    // Unfiltered, the draft tour's review is listed but its slug and name are not.
    const all = (await listApprovedReviews({ limit: 50 })).reviews.find((review) => review.id === onDraft.id);
    expect(all).toMatchObject({ tourSlug: null, tourName: null });
  });

  it('paginates newest first with a cursor', async () => {
    const created = [];
    for (let index = 0; index < 5; index += 1) {
      created.push(
        await insertReview({
          tourId: ids.empty,
          status: 'approved',
          createdAt: new Date(Date.UTC(2026, 0, 1 + index)),
        }),
      );
    }
    const expected = created.map((review) => review.id).reverse();

    const first = await listApprovedReviews({ tourSlug: slugs.empty, limit: 2 });
    expect(first.reviews.map((review) => review.id)).toEqual(expected.slice(0, 2));
    expect(first.nextCursor).not.toBeNull();

    const second = await listApprovedReviews({ tourSlug: slugs.empty, limit: 2, cursor: first.nextCursor! });
    expect(second.reviews.map((review) => review.id)).toEqual(expected.slice(2, 4));

    const third = await listApprovedReviews({ tourSlug: slugs.empty, limit: 2, cursor: second.nextCursor! });
    expect(third.reviews.map((review) => review.id)).toEqual(expected.slice(4));
    expect(third.nextCursor).toBeNull();
  });

  it('getTourRatings counts approved reviews only', async () => {
    await insertReview({ tourId: ids.published, status: 'approved', rating: 5 });
    await insertReview({ tourId: ids.published, status: 'approved', rating: 4 });
    await insertReview({ tourId: ids.published, status: 'approved', rating: 4 });
    await insertReview({ tourId: ids.published, status: 'approved', rating: 4 });
    await insertReview({ tourId: ids.published, status: 'pending', rating: 1 });
    await insertReview({ tourId: ids.published, status: 'hidden', rating: 1 });

    const ratings = await getTourRatings([ids.published, ids.empty]);
    expect(ratings[ids.published]).toEqual({ average: 4.3, count: 4 }); // 17 / 4 = 4.25
    expect(ratings[ids.empty]).toBeUndefined();
    expect(await getTourRatings([])).toEqual({});
  });

  it('bulk approve touches only pending five-star reviews', async () => {
    const fiveStar = await insertReview({ status: 'pending', rating: 5 });
    const fourStar = await insertReview({ status: 'pending', rating: 4 });

    expect(await approvePendingFiveStarReviews('staff-bulk')).toBe(1);

    const rows = await getDb().select().from(reviews).where(inArray(reviews.id, [fiveStar.id, fourStar.id]));
    expect(rows.find((row) => row.id === fiveStar.id)).toMatchObject({
      status: 'approved',
      moderatedBy: 'staff-bulk',
    });
    expect(rows.find((row) => row.id === fiveStar.id)?.moderatedAt).toBeInstanceOf(Date);
    expect(rows.find((row) => row.id === fourStar.id)).toMatchObject({
      status: 'pending',
      moderatedAt: null,
      moderatedBy: null,
    });
  });

  it('bulk approve leaves approved, hidden and lower-rated reviews unchanged', async () => {
    const pendingFive = await insertReview({ status: 'pending', rating: 5 });
    const pendingFour = await insertReview({ status: 'pending', rating: 4 });
    const approvedFive = await insertReview({ status: 'approved', rating: 5 });
    const hiddenFive = await insertReview({ status: 'hidden', rating: 5 });

    expect(await approvePendingFiveStarReviews('staff-bulk')).toBe(1);

    const rows = await getDb()
      .select()
      .from(reviews)
      .where(inArray(reviews.id, [pendingFive.id, pendingFour.id, approvedFive.id, hiddenFive.id]));
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get(pendingFive.id)).toMatchObject({ status: 'approved', moderatedBy: 'staff-bulk' });
    expect(byId.get(pendingFour.id)).toMatchObject({ status: 'pending', moderatedAt: null, moderatedBy: null });
    expect(byId.get(approvedFive.id)).toMatchObject({ status: 'approved', moderatedAt: null, moderatedBy: null });
    expect(byId.get(hiddenFive.id)).toMatchObject({ status: 'hidden', moderatedAt: null, moderatedBy: null });
  });

  it('status change records moderated_at and moderated_by', async () => {
    const pending = await insertReview({ status: 'pending' });
    const before = new Date();

    const updated = await setReviewStatus(pending.id, 'hidden', 'staff-one');

    expect(updated).toMatchObject({ id: pending.id, status: 'hidden', moderatedBy: 'staff-one' });
    expect(updated.moderatedAt).toBeInstanceOf(Date);
    expect(updated.moderatedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime());
  });

  it('listPublishedTours carries the rating, or null without approved reviews', async () => {
    await insertReview({ tourId: ids.published, status: 'approved', rating: 5 });
    await insertReview({ tourId: ids.published, status: 'approved', rating: 4 });
    await insertReview({ tourId: ids.empty, status: 'pending', rating: 5 });

    const list = await listPublishedTours();
    expect(list.find((tour) => tour.id === slugs.published)?.rating).toEqual({ average: 4.5, count: 2 });
    expect(list.find((tour) => tour.id === slugs.empty)?.rating).toBeNull();
  });

  it('check constraints reject bad values', async () => {
    const bad: Array<[Partial<NewReview>, string]> = [
      [{ rating: 6 }, 'reviews_rating_check'],
      [{ rating: 0 }, 'reviews_rating_check'],
      [{ text: 'too short' }, 'reviews_text_check'],
      [{ text: 'x'.repeat(2001) }, 'reviews_text_check'],
      [{ name: '' }, 'reviews_name_check'],
      [{ name: 'x'.repeat(81) }, 'reviews_name_check'],
      [{ countryCode: 'de' }, 'reviews_country_code_check'],
      [{ tripMonth: '2026-13' }, 'reviews_trip_month_check'],
      [{ tripMonth: '2026-8' }, 'reviews_trip_month_check'],
    ];
    for (const [values, constraint] of bad) {
      const error = await failureOf(insertReview({ status: 'pending', ...values }));
      expect(errorChain(error)).toContain(constraint);
    }
  });
});

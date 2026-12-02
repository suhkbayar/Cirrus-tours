import { createReview, listApprovedReviews, parseReviewCursor, ReviewInputError } from '@cirrus/db';
import type { PublicReviewDTO, ReviewConfirmation, ReviewListDTO } from '@cirrus/db/types';
import { HttpError, isHoneypotTripped, json, rateLimit, readJson, readQuery, z, type Router } from '@cirrus/server';
import { CATALOG_CACHE_CONTROL } from './catalog.js';

const TIME_ZONE = 'Asia/Ulaanbaatar';
const monthFormat = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit' });

/** The current month in Ulaanbaatar as YYYY-MM. Reads the clock on every call. */
function currentMonthInUlaanbaatar(): string {
  const parts = Object.fromEntries(monthFormat.formatToParts(new Date()).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}`;
}

/** An empty string on an optional field means "not given". */
const emptyToUndefined = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

const tripMonth = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month as YYYY-MM.')
    // YYYY-MM strings sort the same as the months they name.
    .refine((value) => value <= currentMonthInUlaanbaatar(), 'The trip cannot be in the future.')
    .optional(),
);

const reviewSchema = z.object({
  tourSlug: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(100).optional()),
  name: z.string().trim().min(1).max(80),
  countryCode: z.preprocess(
    (value) => emptyToUndefined(typeof value === 'string' ? value.trim().toUpperCase() : value),
    z.string().regex(/^[A-Z]{2}$/, 'Use a 2-letter country code.').optional(),
  ),
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().min(20).max(2000),
  tripMonth,
  email: z.preprocess(emptyToUndefined, z.string().trim().max(254).pipe(z.email()).optional()),
  // Honeypot: a hidden form field that people never fill in. See the handler.
  website: z.string().max(500).optional(),
});

/** 3 reviews per client per hour. Every POST counts, valid or not. */
const limitReviews = rateLimit({ bucket: 'reviews', limit: 3, windowSeconds: 3600 });

const listQuerySchema = z.object({
  tour: z.string().trim().min(1).max(100).optional(),
  cursor: z
    .string()
    .max(500)
    .refine((value) => parseReviewCursor(value) !== undefined, 'Invalid cursor.')
    .optional(),
});

/** An explicit whitelist: even if the database layer returned more, `email` and `status` never get out. */
function publicReview(review: PublicReviewDTO): PublicReviewDTO {
  return {
    id: review.id,
    tourSlug: review.tourSlug,
    tourName: review.tourName,
    name: review.name,
    countryCode: review.countryCode,
    rating: review.rating,
    text: review.text,
    tripMonth: review.tripMonth,
    createdAt: review.createdAt,
  };
}

/**
 * POST /api/reviews stores a pending review; GET /api/reviews lists approved ones, newest first, cached like the
 * catalog. The response never repeats the email. A filled `website` field is a bot: it gets the normal 201 and
 * nothing is stored. GET is not rate limited.
 */
export function registerReviews(router: Router) {
  router.post('/api/reviews', async (context) => {
    await limitReviews(context);
    const { request } = context;
    const { website, ...review } = await readJson(request, reviewSchema);

    if (isHoneypotTripped(website)) {
      const fake: ReviewConfirmation = { status: 'pending' };
      return json(fake, { status: 201, headers: { 'cache-control': 'no-store' } });
    }

    try {
      await createReview(review);
    } catch (error) {
      if (error instanceof ReviewInputError) {
        throw new HttpError(422, 'REVIEW_INVALID', 'Please check the highlighted fields.', error.fields);
      }
      throw error;
    }

    const confirmation: ReviewConfirmation = { status: 'pending' };
    return json(confirmation, { status: 201, headers: { 'cache-control': 'no-store' } });
  });

  router.get('/api/reviews', async ({ url }) => {
    const query = readQuery(url, listQuerySchema);
    const result = await listApprovedReviews({ tourSlug: query.tour, cursor: query.cursor });
    const body: ReviewListDTO = { reviews: result.reviews.map(publicReview), nextCursor: result.nextCursor };
    return json(body, { headers: { 'cache-control': CATALOG_CACHE_CONTROL } });
  });
}

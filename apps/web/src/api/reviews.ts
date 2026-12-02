import type { PublicReviewDTO, ReviewConfirmation, ReviewListDTO, ReviewRequest } from '@cirrus/db/types';
import { ApiError, apiFetch } from './client';

export type { PublicReviewDTO, ReviewConfirmation, ReviewListDTO, ReviewRequest, TourRatingDTO } from '@cirrus/db/types';

type ListReviewsOptions = {
  tour?: string;
  cursor?: string;
  signal?: AbortSignal;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isPublicReview(value: unknown): value is PublicReviewDTO {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    (value.tourSlug === null || typeof value.tourSlug === 'string') &&
    (value.tourName === null || typeof value.tourName === 'string') &&
    typeof value.name === 'string' &&
    (value.countryCode === null || typeof value.countryCode === 'string') &&
    Number.isInteger(value.rating) &&
    typeof value.rating === 'number' &&
    value.rating >= 1 &&
    value.rating <= 5 &&
    typeof value.text === 'string' &&
    (value.tripMonth === null || typeof value.tripMonth === 'string') &&
    typeof value.createdAt === 'string'
  );
}

function isReviewList(value: unknown): value is ReviewListDTO {
  return (
    isRecord(value) &&
    Array.isArray(value.reviews) &&
    value.reviews.every(isPublicReview) &&
    (value.nextCursor === null || typeof value.nextCursor === 'string')
  );
}

/** GET approved reviews, optionally scoped to a tour and continued from an opaque cursor. */
export async function listReviews({ tour, cursor, signal }: ListReviewsOptions = {}): Promise<ReviewListDTO> {
  const query = new URLSearchParams();
  if (tour) query.set('tour', tour);
  if (cursor) query.set('cursor', cursor);
  const suffix = query.size > 0 ? `?${query}` : '';
  const result = await apiFetch<unknown>(`/api/reviews${suffix}`, { signal });

  if (!isReviewList(result)) {
    throw new ApiError(200, 'INVALID_RESPONSE', 'The server sent an unreadable answer.');
  }
  return result;
}

/** POST a review for moderation. Pending reviews are never returned by the public list endpoint. */
export async function createReview(request: ReviewRequest): Promise<ReviewConfirmation> {
  const confirmation = await apiFetch<unknown>('/api/reviews', {
    method: 'POST',
    body: request,
    expectStatus: 201,
  });

  if (!isRecord(confirmation) || confirmation.status !== 'pending') {
    throw new ApiError(201, 'INVALID_RESPONSE', 'The server sent an unreadable answer.');
  }
  return { status: 'pending' };
}

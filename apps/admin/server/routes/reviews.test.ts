import { createRouter } from '@cirrus/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  listAdminReviews: vi.fn(),
  countReviewsByStatus: vi.fn(),
  setReviewStatus: vi.fn(),
  approvePendingFiveStarReviews: vi.fn(),
}));

import {
  ReviewModerationError,
  approvePendingFiveStarReviews,
  countReviewsByStatus,
  listAdminReviews,
  setReviewStatus,
} from '@cirrus/db';
import { registerReviews } from './reviews.js';

const id = '2912d30c-6e77-4e20-bfee-d9ec61107cb8';
const review = {
  id,
  tourId: '5b15c565-9841-42d1-87a1-080f6e251735',
  tourName: 'Gobi Desert Odyssey',
  name: 'Test Traveller',
  countryCode: 'DE',
  rating: 5,
  text: 'A wonderful trip with an excellent guide.',
  tripMonth: '2026-08',
  email: 'traveller@example.com',
  status: 'pending' as const,
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  moderatedAt: null,
  moderatedBy: null,
};
const counts = { pending: 2, approved: 3, hidden: 1 };

function testRouter() {
  const router = createRouter();
  router.use('/api/admin', (context) => {
    const role = context.request.headers.get('x-test-role');
    if (!role) return new Response('unauthenticated', { status: 401 });
    context.locals.user = { id: `user-${role}`, name: 'Test', email: 'test@example.com', role };
  });
  registerReviews(router);
  return router;
}

function send(method: string, path: string, body?: unknown, role: string | null = 'staff') {
  const headers: Record<string, string> = {};
  if (role) headers['x-test-role'] = role;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return testRouter().handle(
    new Request(`http://localhost${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

describe('admin review routes (stubbed database)', () => {
  beforeEach(() => {
    vi.mocked(listAdminReviews).mockResolvedValue({ items: [review], nextCursor: 'next-page' });
    vi.mocked(countReviewsByStatus).mockResolvedValue(counts);
    vi.mocked(setReviewStatus).mockResolvedValue({ ...review, status: 'approved', moderatedAt: new Date(), moderatedBy: 'user-staff' });
    vi.mocked(approvePendingFiveStarReviews).mockResolvedValue(2);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('answers 401 when signed out and calls nothing', async () => {
    expect((await send('GET', '/api/admin/reviews', undefined, null)).status).toBe(401);
    expect(listAdminReviews).not.toHaveBeenCalled();
  });

  it('lists uncached full review rows with a status, cursor and counts', async () => {
    const cursor = Buffer.from(JSON.stringify({ createdAt: review.createdAt.toISOString(), id })).toString('base64url');
    const response = await send('GET', `/api/admin/reviews?status=pending&cursor=${encodeURIComponent(cursor)}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      items: [{ id, email: 'traveller@example.com', tourName: 'Gobi Desert Odyssey' }],
      nextCursor: 'next-page',
      counts,
    });
    expect(listAdminReviews).toHaveBeenCalledWith({ status: 'pending', cursor });
  });

  it('rejects invalid list query values with 422', async () => {
    expect((await send('GET', '/api/admin/reviews?status=deleted')).status).toBe(422);
    expect((await send('GET', '/api/admin/reviews?cursor=broken')).status).toBe(422);
    expect(listAdminReviews).not.toHaveBeenCalled();
  });

  it('changes status with the signed-in user id', async () => {
    const response = await send('PATCH', `/api/admin/reviews/${id}`, { status: 'approved' });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(setReviewStatus).toHaveBeenCalledWith(id, 'approved', 'user-staff');
  });

  it('rejects an invalid status before calling the database', async () => {
    const response = await send('PATCH', `/api/admin/reviews/${id}`, { status: 'deleted' });
    expect(response.status).toBe(422);
    expect(setReviewStatus).not.toHaveBeenCalled();
  });

  it('maps an unknown review to REVIEW_NOT_FOUND', async () => {
    vi.mocked(setReviewStatus).mockRejectedValue(new ReviewModerationError());
    const response = await send('PATCH', `/api/admin/reviews/${id}`, { status: 'hidden' });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: { code: 'REVIEW_NOT_FOUND', message: 'Review not found.' } });
  });

  it('bulk approves with the signed-in user id and returns the count', async () => {
    const response = await send('POST', '/api/admin/reviews/approve-five-star');

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ approved: 2 });
    expect(approvePendingFiveStarReviews).toHaveBeenCalledExactlyOnceWith('user-staff');
  });
});

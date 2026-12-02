import {
  ReviewModerationError,
  adminReviewListQuerySchema,
  approvePendingFiveStarReviews,
  countReviewsByStatus,
  listAdminReviews,
  reviewStatusUpdateSchema,
  setReviewStatus,
} from '@cirrus/db';
import { HttpError, json, readJson, readQuery, type Router } from '@cirrus/server';
import { currentUser } from '../lib/session.js';

const noStore = { 'cache-control': 'no-store' };

function toReviewHttpError(error: unknown): unknown {
  if (error instanceof ReviewModerationError) {
    return new HttpError(404, error.code, error.message);
  }
  return error;
}

/** Staff review listing and moderation actions, protected by the shared /api/admin guard. */
export function registerReviews(router: Router): void {
  router.get('/api/admin/reviews', async (context) => {
    const query = readQuery(context.url, adminReviewListQuerySchema);
    const [{ items, nextCursor }, counts] = await Promise.all([
      listAdminReviews(query),
      countReviewsByStatus(),
    ]);
    return json({ items, nextCursor, counts }, { headers: noStore });
  });

  router.patch('/api/admin/reviews/:id', async (context) => {
    const { status } = await readJson(context.request, reviewStatusUpdateSchema);
    try {
      const review = await setReviewStatus(context.params.id, status, currentUser(context).id);
      return json(review, { headers: noStore });
    } catch (error) {
      throw toReviewHttpError(error);
    }
  });

  router.post('/api/admin/reviews/approve-five-star', async (context) => {
    const approved = await approvePendingFiveStarReviews(currentUser(context).id);
    return json({ approved }, { headers: noStore });
  });
}

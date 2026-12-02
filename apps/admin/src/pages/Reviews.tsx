import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, EyeOff, Star } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { ApiError } from '@/lib/api';
import {
  approvePendingFiveStars,
  changeReviewStatus,
  formatTripMonth,
  listReviews,
  reviewInitial,
  type AdminReview,
  type ReviewCounts,
  type ReviewStatus,
} from '@/lib/reviews';

const tabs: { value: ReviewStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'hidden', label: 'Hidden' },
];

const emptyCounts: ReviewCounts = { pending: 0, approved: 0, hidden: 0 };

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'REVIEW_NOT_FOUND') return 'That review no longer exists.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

function actionLabel(status: ReviewStatus): string {
  return status === 'approved' ? 'Review approved.' : status === 'hidden' ? 'Review hidden.' : 'Review moved to pending.';
}

function EmptyState({ status }: { status: ReviewStatus }) {
  if (status === 'pending') {
    return <p className="p-10 text-center text-sm text-muted">All caught up. New reviews will show up here.</p>;
  }
  return (
    <p className="p-10 text-center text-sm text-muted">
      {status === 'approved' ? 'No approved reviews yet.' : 'Nothing hidden.'}
    </p>
  );
}

export default function Reviews() {
  const [status, setStatus] = useState<ReviewStatus>('pending');
  const statusRef = useRef(status);
  const [items, setItems] = useState<AdminReview[] | null>(null);
  const [counts, setCounts] = useState<ReviewCounts>(emptyCounts);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [changing, setChanging] = useState<Set<string>>(() => new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const requestId = useRef(0);
  statusRef.current = status;

  const load = useCallback(async (requestedStatus: ReviewStatus, cursor?: string) => {
    const id = ++requestId.current;
    if (cursor) setLoadingMore(true);
    else setItems(null);
    try {
      const result = await listReviews(requestedStatus, cursor);
      if (id !== requestId.current || requestedStatus !== statusRef.current) return;
      setItems((current) => (cursor ? [...(current ?? []), ...result.items] : result.items));
      setNextCursor(result.nextCursor);
      setCounts(result.counts);
      setLoadError(null);
    } catch (error) {
      if (id === requestId.current) setLoadError(errorMessage(error));
    } finally {
      if (id === requestId.current) setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void load(status);
  }, [load, status]);

  function markChanging(id: string, active: boolean) {
    setChanging((current) => {
      const next = new Set(current);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function undo(review: AdminReview, previousStatus: ReviewStatus) {
    try {
      await changeReviewStatus(review.id, previousStatus);
      toast.success('Review status restored.');
      await load(statusRef.current);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function changeStatus(review: AdminReview, nextStatus: ReviewStatus) {
    if (changing.has(review.id)) return;
    markChanging(review.id, true);
    try {
      await changeReviewStatus(review.id, nextStatus);
      setItems((current) => current?.filter((item) => item.id !== review.id) ?? null);
      setCounts((current) => ({
        ...current,
        [review.status]: Math.max(0, current[review.status] - 1),
        [nextStatus]: current[nextStatus] + 1,
      }));
      toast.success(actionLabel(nextStatus), {
        action: { label: 'Undo', onClick: () => void undo(review, review.status) },
      });
    } catch (error) {
      toast.error(errorMessage(error));
      if (error instanceof ApiError && error.code === 'REVIEW_NOT_FOUND') await load(statusRef.current);
    } finally {
      markChanging(review.id, false);
    }
  }

  const pendingFiveStarCount = status === 'pending' ? (items ?? []).filter((review) => review.rating === 5).length : 0;

  async function approveAll() {
    if (bulkBusy) return;
    setConfirmBulk(false);
    setBulkBusy(true);
    try {
      const result = await approvePendingFiveStars();
      toast.success(`${result.approved} ${result.approved === 1 ? 'review' : 'reviews'} approved.`);
      await load(statusRef.current);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Reviews</h1>
          <p className="mt-2 text-muted">Approve traveller feedback before it appears on the website.</p>
        </div>
        {status === 'pending' && pendingFiveStarCount > 0 && (
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => setConfirmBulk(true)}
            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-60"
          >
            {bulkBusy ? 'Approving…' : 'Approve all 5-star'}
          </button>
        )}
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto" role="tablist" aria-label="Review status">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={status === tab.value}
            onClick={() => setStatus(tab.value)}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium ${
              status === tab.value ? 'border-navy bg-navy text-white' : 'border-line bg-white text-ink hover:bg-paper'
            }`}
          >
            {tab.label} <span className="ml-1 opacity-70">{counts[tab.value]}</span>
          </button>
        ))}
      </div>

      <div className="mt-5">
        {loadError ? (
          <div className="rounded-lg border border-line bg-white p-6 text-sm" role="alert">
            <p className="text-red-800">{loadError}</p>
            <button type="button" onClick={() => void load(status)} className="mt-3 text-blue underline">
              Try again
            </button>
          </div>
        ) : !items ? (
          <p className="rounded-lg border border-line bg-white p-6 text-sm text-muted">Loading reviews…</p>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-white">
            <EmptyState status={status} />
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {items.map((review) => (
              <article key={review.id} className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5">
                <header className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-100 font-semibold text-amber-900" aria-hidden="true">
                    {reviewInitial(review.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-semibold">{review.name}</h2>
                    <p className="text-xs uppercase tracking-wide text-muted">{review.countryCode ?? 'Country not provided'}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-amber-600" aria-label={`${review.rating} out of 5 stars`}>
                    <Star size={16} fill="currentColor" aria-hidden="true" /> {review.rating}
                  </span>
                </header>

                <div>
                  <p className="text-xs font-medium text-muted">
                    {review.tourName ?? 'General review'} · {formatTripMonth(review.tripMonth)}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">{review.text}</p>
                </div>

                <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
                  {review.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={changing.has(review.id)}
                      onClick={() => void changeStatus(review, 'approved')}
                      className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      <Check size={16} /> Approve
                    </button>
                  )}
                  {review.status !== 'hidden' && (
                    <button
                      type="button"
                      disabled={changing.has(review.id)}
                      onClick={() => void changeStatus(review, 'hidden')}
                      className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm font-medium hover:bg-paper disabled:opacity-60"
                    >
                      <EyeOff size={16} /> Hide
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {nextCursor && items && (
        <div className="mt-5 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void load(status, nextCursor)}
            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-60"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmBulk}
        title="Approve all pending 5-star reviews?"
        description={`${pendingFiveStarCount} ${pendingFiveStarCount === 1 ? 'review' : 'reviews'} will be published on the website.`}
        confirmLabel="Approve all"
        onCancel={() => setConfirmBulk(false)}
        onConfirm={() => void approveAll()}
      />
    </section>
  );
}

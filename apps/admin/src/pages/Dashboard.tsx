import { useCallback, useEffect, useState } from 'react';
import { Check, EyeOff, Plus, Star } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import NewTourDialog from '@/components/NewTourDialog';
import { api, ApiError } from '@/lib/api';
import { useUser } from '@/lib/auth-context';
import { receivedAgo } from '@/lib/bookings';
import { changeReviewStatus, formatTripMonth, type ReviewStatus } from '@/lib/reviews';
import { createTour, type TourCreateInput } from '@/lib/tours';

type DashboardKpi = {
  key: 'newBookings' | 'ordersPending' | 'revenue' | 'reviewsPending';
  label: string;
  value: number;
  delta: string;
};

type DashboardBooking = {
  code: string;
  name: string;
  country: string | null;
  tour: string;
  date: string | null;
  partySize: number;
  receivedAt: string;
};

type DashboardReview = {
  id: string;
  name: string;
  countryCode: string | null;
  rating: number;
  text: string;
  tourName: string | null;
  tripMonth: string | null;
  createdAt: string;
};

type DashboardDeparture = {
  id: string;
  tourName: string;
  date: string;
  seatsTaken: number;
  capacity: number;
};

type DashboardResponse = {
  kpis: DashboardKpi[];
  newBookings: DashboardBooking[];
  pendingReviews: DashboardReview[];
  nextDepartures: DashboardDeparture[];
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'REVIEW_NOT_FOUND') return 'That review no longer exists.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || 'there';
}

const dayFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

const calendarDateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const moneyFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function calendarDate(value: string | null): string {
  if (!value) return 'Flexible dates';
  return calendarDateFormat.format(new Date(`${value}T00:00:00Z`));
}

function kpiValue(kpi: DashboardKpi): string {
  return kpi.key === 'revenue' ? moneyFormat.format(kpi.value / 100) : kpi.value.toLocaleString('en-US');
}

function departureFill(departure: DashboardDeparture): number {
  if (departure.capacity <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((departure.seatsTaken / departure.capacity) * 100)));
}

export default function Dashboard() {
  const user = useUser();
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [siteUrl, setSiteUrl] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState<Set<string>>(() => new Set());
  const [newTourOpen, setNewTourOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [nextDashboard, settings] = await Promise.all([
        api<DashboardResponse>('/api/admin/dashboard'),
        api<{ siteUrl: string }>('/api/admin/settings').catch(() => ({ siteUrl: '' })),
      ]);
      setDashboard(nextDashboard);
      setSiteUrl(settings.siteUrl);
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function markReviewBusy(id: string, busy: boolean) {
    setReviewBusy((current) => {
      const next = new Set(current);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function moderateReview(review: DashboardReview, status: Extract<ReviewStatus, 'approved' | 'hidden'>) {
    if (reviewBusy.has(review.id)) return;
    markReviewBusy(review.id, true);
    try {
      await changeReviewStatus(review.id, status);
      setDashboard((current) =>
        current
          ? {
              ...current,
              pendingReviews: current.pendingReviews.filter((item) => item.id !== review.id),
              kpis: current.kpis.map((kpi) =>
                kpi.key === 'reviewsPending'
                  ? {
                      ...kpi,
                      value: Math.max(0, kpi.value - 1),
                      delta: kpi.value <= 1 ? 'All caught up' : kpi.delta,
                    }
                  : kpi,
              ),
            }
          : current,
      );
      toast.success(status === 'approved' ? 'Review approved.' : 'Review hidden.');
    } catch (error) {
      toast.error(errorMessage(error));
      if (error instanceof ApiError && error.code === 'REVIEW_NOT_FOUND') await load();
    } finally {
      markReviewBusy(review.id, false);
    }
  }

  async function handleCreate(input: TourCreateInput) {
    setCreateBusy(true);
    setCreateError(null);
    try {
      const created = await createTour(input);
      setNewTourOpen(false);
      navigate(`/tours/${created.id}`);
    } catch (error) {
      setCreateError(errorMessage(error));
    } finally {
      setCreateBusy(false);
    }
  }

  const now = new Date();

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {greeting(now.getHours())}, {firstName(user.name)}
          </h1>
          <p className="mt-2 text-muted">{dayFormat.format(now)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {siteUrl ? (
            <a
              href={siteUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper"
            >
              View site ↗
            </a>
          ) : (
            <span
              className="cursor-not-allowed rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-muted opacity-60"
              title="Set the public site address in Settings"
            >
              View site ↗
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setNewTourOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            <Plus size={17} /> New tour
          </button>
        </div>
      </div>

      {loadError ? (
        <div className="mt-6 rounded-lg border border-line bg-white p-6 text-sm" role="alert">
          <p className="text-red-800">{loadError}</p>
          <button type="button" onClick={() => void load()} className="mt-3 text-blue underline">
            Try again
          </button>
        </div>
      ) : !dashboard ? (
        <p className="mt-6 rounded-lg border border-line bg-white p-6 text-sm text-muted">Loading dashboard…</p>
      ) : (
        <>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {dashboard.kpis.map((kpi) => (
              <article key={kpi.key} className="rounded-xl border border-line bg-white p-5">
                <p className="text-sm font-medium text-muted">{kpi.label}</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight">{kpiValue(kpi)}</p>
                <p className="mt-2 text-xs text-muted">{kpi.delta}</p>
              </article>
            ))}
          </div>

          <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)]">
            <section className="overflow-hidden rounded-xl border border-line bg-white" aria-labelledby="new-bookings-title">
              <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
                <h2 id="new-bookings-title" className="font-semibold">New bookings</h2>
                <Link to="/bookings" className="text-sm font-medium text-blue hover:underline">See all →</Link>
              </header>
              {dashboard.newBookings.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted">No new bookings. You’re all caught up.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-2xl text-left text-sm">
                    <thead className="bg-paper text-xs text-muted">
                      <tr>
                        <th className="px-5 py-3 font-medium">Traveller</th>
                        <th className="px-4 py-3 font-medium">Trip</th>
                        <th className="px-4 py-3 font-medium">Date</th>
                        <th className="px-4 py-3 font-medium">Party</th>
                        <th className="px-5 py-3 text-right font-medium">Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.newBookings.map((booking) => (
                        <tr key={booking.code} className="border-t border-line">
                          <td className="px-5 py-3">
                            <p className="font-medium">{booking.name}</p>
                            <p className="mt-0.5 font-mono text-xs text-muted">
                              {booking.code}{booking.country ? ` · ${booking.country}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3">{booking.tour}</td>
                          <td className="whitespace-nowrap px-4 py-3">{calendarDate(booking.date)}</td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {booking.partySize} {booking.partySize === 1 ? 'person' : 'people'}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right text-muted" title={new Date(booking.receivedAt).toLocaleString()}>
                            {receivedAgo(booking.receivedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-line bg-white" aria-labelledby="departures-title">
              <header className="border-b border-line px-5 py-4">
                <h2 id="departures-title" className="font-semibold">Next departures</h2>
              </header>
              {dashboard.nextDepartures.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted">No upcoming departures for published tours.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {dashboard.nextDepartures.map((departure) => {
                    const fill = departureFill(departure);
                    return (
                      <li key={departure.id} className="px-5 py-4">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="text-sm font-medium">{departure.tourName}</p>
                            <p className="mt-0.5 text-xs text-muted">{calendarDate(departure.date)}</p>
                          </div>
                          <p className="whitespace-nowrap text-xs font-medium text-muted">
                            {departure.seatsTaken}/{departure.capacity} filled
                          </p>
                        </div>
                        <div
                          className="mt-3 h-2 overflow-hidden rounded-full bg-paper"
                          role="progressbar"
                          aria-label={`${departure.tourName} seats filled`}
                          aria-valuemin={0}
                          aria-valuemax={departure.capacity}
                          aria-valuenow={departure.seatsTaken}
                        >
                          <div
                            className={`h-full rounded-full ${fill >= 80 ? 'bg-amber-500' : 'bg-blue'}`}
                            style={{ width: `${fill}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <section className="mt-6 rounded-xl border border-line bg-white" aria-labelledby="reviews-title">
            <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
              <h2 id="reviews-title" className="font-semibold">Reviews waiting for you</h2>
              <Link to="/reviews" className="text-sm font-medium text-blue hover:underline">Moderate →</Link>
            </header>
            {dashboard.pendingReviews.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">All caught up. New reviews will appear here.</p>
            ) : (
              <div className="grid divide-y divide-line lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                {dashboard.pendingReviews.map((review) => (
                  <article key={review.id} className="flex min-w-0 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold">{review.name}</h3>
                        <p className="mt-0.5 text-xs text-muted">
                          {review.countryCode ?? 'Country not provided'} · {review.tourName ?? 'General review'}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-sm font-medium text-amber-600" aria-label={`${review.rating} out of 5 stars`}>
                        <Star size={15} fill="currentColor" aria-hidden="true" /> {review.rating}
                      </span>
                    </div>
                    <p className="mt-3 text-sm leading-6">{review.text}</p>
                    <p className="mt-2 text-xs text-muted">{formatTripMonth(review.tripMonth)}</p>
                    <div className="mt-auto flex gap-2 pt-4">
                      <button
                        type="button"
                        disabled={reviewBusy.has(review.id)}
                        onClick={() => void moderateReview(review, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <Check size={14} /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={reviewBusy.has(review.id)}
                        onClick={() => void moderateReview(review, 'hidden')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-xs font-medium hover:bg-paper disabled:opacity-60"
                      >
                        <EyeOff size={14} /> Hide
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <NewTourDialog
        open={newTourOpen}
        busy={createBusy}
        error={createError}
        onClose={() => {
          setNewTourOpen(false);
          setCreateError(null);
        }}
        onCreate={(input) => void handleCreate(input)}
      />
    </section>
  );
}

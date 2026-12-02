import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Mail, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import {
  allowedBookingTransitions,
  bookingTitle,
  dateLabel,
  mailtoLink,
  receivedAgo,
  travellersLabel,
  whatsappLink,
  type BookingStatus,
} from '@/lib/bookings';

type BookingItem = {
  id: string;
  code: string;
  status: BookingStatus;
  direction: 'inbound' | 'outbound';
  tourName: string | null;
  destination: string | null;
  dateFrom: string | null;
  dateTo: string | null;
  datesFlexible: boolean;
  adults: number;
  children: number;
  interests: string[];
  dietary: string[];
  dietaryOther: string;
  notes: string;
  gift: boolean;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  preferredChannel: 'email' | 'whatsapp' | 'phone';
  gear: { gearId: string; name: string; quantity: number; unitPriceCents: number }[];
  staffNotes: string;
  createdAt: string;
};

type Counts = { all: number } & Record<BookingStatus, number>;
type ListResponse = { items: BookingItem[]; nextCursor: string | null; counts: Counts };

const tabs: { value: BookingStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const statusStyles: Record<BookingStatus, string> = {
  new: 'bg-amber-100 text-amber-900',
  contacted: 'bg-blue/10 text-blue',
  confirmed: 'bg-emerald-100 text-emerald-900',
  cancelled: 'bg-slate-200 text-slate-700',
};

const statusLabels: Record<BookingStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
};

const actionLabels: Record<BookingStatus, string> = {
  new: 'Reopen',
  contacted: 'Mark contacted',
  confirmed: 'Confirm booking',
  cancelled: 'Cancel booking',
};

const channelLabels = { email: 'Email', whatsapp: 'WhatsApp', phone: 'Phone' } as const;
const emptyCounts: Counts = { all: 0, new: 0, contacted: 0, confirmed: 0, cancelled: 0 };

function message(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'DEPARTURE_FULL') {
      return 'This departure does not have enough free seats for the party. Nothing was changed.';
    }
    if (error.code === 'INVALID_TRANSITION') return 'That booking changed elsewhere. The list was refreshed.';
    if (error.code === 'BOOKING_NOT_FOUND') return 'That booking no longer exists.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

/** Requests made before the field existed have no dietary answer. */
function dietaryLabel({ dietary, dietaryOther }: Pick<BookingItem, 'dietary' | 'dietaryOther'>) {
  const labels = dietary.filter((option) => option !== 'Other');
  if (dietary.includes('Other')) labels.push(dietaryOther.trim() ? `Other: ${dietaryOther.trim()}` : 'Other');
  return labels.length > 0 ? labels.join(', ') : 'Not given';
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-paper px-2.5 py-1 text-xs text-ink ring-1 ring-line">{children}</span>;
}

type NotesState = 'idle' | 'saving' | 'saved' | 'error';

function BookingCard({
  booking,
  onUpdated,
  onStatusChanged,
}: {
  booking: BookingItem;
  onUpdated: (booking: BookingItem) => void;
  onStatusChanged: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(booking.staffNotes);
  const [notesState, setNotesState] = useState<NotesState>('idle');
  const [changing, setChanging] = useState(false);
  const notesId = useId();
  const saving = useRef(false);

  const whatsapp = whatsappLink(booking.contactPhone, booking.code, booking.contactName);
  const transitions = allowedBookingTransitions(booking.status);

  async function saveNotes() {
    if (draft === booking.staffNotes || saving.current) return;
    saving.current = true;
    setNotesState('saving');
    try {
      const updated = await api<BookingItem>(`/api/admin/bookings/${encodeURIComponent(booking.code)}`, {
        method: 'PATCH',
        body: { staffNotes: draft },
      });
      onUpdated({ ...booking, ...updated });
      setNotesState('saved');
    } catch (error) {
      setNotesState('error');
      toast.error(message(error));
    } finally {
      saving.current = false;
    }
  }

  async function changeStatus(to: BookingStatus) {
    if (changing) return;
    if (to === 'cancelled') {
      const seats = booking.status === 'confirmed' ? ' Its seats go back to the departure.' : '';
      if (!window.confirm(`Cancel booking ${booking.code} for ${booking.contactName}?${seats}`)) return;
    }
    setChanging(true);
    try {
      await api<BookingItem>(`/api/admin/bookings/${encodeURIComponent(booking.code)}`, {
        method: 'PATCH',
        body: { status: to },
      });
      toast.success(`${booking.code} is now ${statusLabels[to].toLowerCase()}.`);
      await onStatusChanged();
    } catch (error) {
      toast.error(message(error));
      if (error instanceof ApiError && (error.code === 'INVALID_TRANSITION' || error.code === 'BOOKING_NOT_FOUND')) {
        await onStatusChanged();
      }
    } finally {
      setChanging(false);
    }
  }

  return (
    <article className="rounded-lg border border-line bg-white p-5" aria-label={`Booking ${booking.code}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <p>
          <span className="font-mono font-medium text-ink">{booking.code}</span> · received{' '}
          <span title={new Date(booking.createdAt).toLocaleString()}>{receivedAgo(booking.createdAt)}</span>
        </p>
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[booking.status]}`}>
          {statusLabels[booking.status]}
        </span>
      </div>

      <h2 className="mt-2 text-lg font-semibold">{booking.contactName}</h2>
      <p className="text-sm font-medium text-blue">{bookingTitle(booking)}</p>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Date</dt>
          <dd>{dateLabel(booking)}</dd>
        </div>
        <div>
          <dt className="text-muted">Travellers</dt>
          <dd>{travellersLabel(booking.adults, booking.children)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted">Dietary needs / allergies</dt>
          <dd>{dietaryLabel(booking)}</dd>
        </div>
        <div>
          <dt className="text-muted">Email</dt>
          <dd className="break-all">
            <a className="text-blue hover:underline" href={`mailto:${booking.contactEmail}`}>
              {booking.contactEmail}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-muted">Phone</dt>
          <dd>
            {booking.contactPhone ? (
              <a className="text-blue hover:underline" href={`tel:${booking.contactPhone}`}>
                {booking.contactPhone}
              </a>
            ) : (
              '—'
            )}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-muted">Prefers {channelLabels[booking.preferredChannel].toLowerCase()}</p>

      {booking.notes && (
        <blockquote className="mt-4 border-l-4 border-line pl-4 text-sm whitespace-pre-wrap text-ink/90 italic">
          “{booking.notes}”
        </blockquote>
      )}

      {(booking.interests.length > 0 || booking.gear.length > 0 || booking.gift) && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Interests and gear">
          {booking.gift && (
            <li>
              <Chip>Gift</Chip>
            </li>
          )}
          {booking.interests.map((interest) => (
            <li key={`interest-${interest}`}>
              <Chip>{interest}</Chip>
            </li>
          ))}
          {booking.gear.map((line) => (
            <li key={`gear-${line.gearId}`}>
              <Chip>
                {line.name} × {line.quantity}
              </Chip>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {transitions.map((to) => (
          <button
            key={to}
            type="button"
            disabled={changing}
            onClick={() => void changeStatus(to)}
            className={`rounded-md px-3.5 py-2 text-sm font-medium disabled:opacity-60 ${
              to === 'cancelled'
                ? 'border border-red-300 text-red-800 hover:bg-red-50'
                : to === 'new'
                  ? 'border border-line bg-white hover:bg-paper'
                  : 'bg-blue text-white hover:opacity-90'
            }`}
          >
            {actionLabels[to]}
          </button>
        ))}
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-line px-3.5 py-2 text-sm font-medium hover:bg-paper"
          >
            <MessageCircle size={15} /> Reply on WhatsApp
          </a>
        )}
        <a
          href={mailtoLink(booking.contactEmail, booking.code, booking.contactName)}
          className="inline-flex items-center gap-1.5 rounded-md border border-line px-3.5 py-2 text-sm font-medium hover:bg-paper"
        >
          <Mail size={15} /> Reply by email
        </a>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={notesId} className="text-sm font-medium">
            Staff notes
          </label>
          <span
            className={`text-xs ${notesState === 'error' ? 'text-red-800' : 'text-muted'}`}
            role="status"
            aria-live="polite"
          >
            {notesState === 'saving' && 'Saving…'}
            {notesState === 'saved' && 'Saved'}
            {notesState === 'error' && 'Could not save. Click out of the box to retry.'}
          </span>
        </div>
        <textarea
          id={notesId}
          value={draft}
          maxLength={5000}
          rows={3}
          onChange={(event) => {
            setDraft(event.target.value);
            if (notesState !== 'saving') setNotesState('idle');
          }}
          onBlur={() => void saveNotes()}
          placeholder="Only staff see this."
          className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
        />
      </div>
    </article>
  );
}

export default function Bookings() {
  const [status, setStatus] = useState<BookingStatus>('new');
  const [items, setItems] = useState<BookingItem[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts>(emptyCounts);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(
    async (cursor?: string) => {
      const id = ++requestId.current;
      if (cursor) setLoadingMore(true);
      else setItems(null);
      try {
        const params = new URLSearchParams({ status });
        if (cursor) params.set('cursor', cursor);
        const result = await api<ListResponse>(`/api/admin/bookings?${params}`);
        if (id !== requestId.current) return;
        setItems((current) => (cursor ? [...(current ?? []), ...result.items] : result.items));
        setNextCursor(result.nextCursor);
        setCounts(result.counts);
        setLoadError(null);
      } catch (error) {
        if (id === requestId.current) setLoadError(message(error));
      } finally {
        if (id === requestId.current) setLoadingMore(false);
      }
    },
    [status],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const replaceItem = useCallback((updated: BookingItem) => {
    setItems((current) => current?.map((item) => (item.id === updated.id ? updated : item)) ?? current);
  }, []);

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Bookings</h1>
      <p className="mt-2 text-muted">Trip requests from the planner. Reply, then confirm or cancel.</p>

      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Booking status">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={status === tab.value}
            onClick={() => setStatus(tab.value)}
            className={`border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ${
              status === tab.value ? 'border-blue text-blue' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {tab.label}{' '}
            <span className="ml-1 rounded-full bg-slate-200 px-1.5 py-0.5 text-xs text-ink">{counts[tab.value]}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-4">
        {loadError ? (
          <div className="rounded-lg border border-line bg-white p-6 text-sm" role="alert">
            <p className="text-red-800">{loadError}</p>
            <button type="button" onClick={() => void load()} className="mt-3 text-blue underline">
              Try again
            </button>
          </div>
        ) : !items ? (
          <p className="rounded-lg border border-line bg-white p-6 text-sm text-muted">Loading bookings…</p>
        ) : items.length === 0 ? (
          <p className="rounded-lg border border-line bg-white p-6 text-sm text-muted">No bookings with this status yet.</p>
        ) : (
          items.map((booking) => (
            <BookingCard key={booking.id} booking={booking} onUpdated={replaceItem} onStatusChanged={() => load()} />
          ))
        )}
      </div>

      {nextCursor && items && (
        <div className="mt-4 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void load(nextCursor)}
            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-60"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </section>
  );
}

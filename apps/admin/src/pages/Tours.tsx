import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Image, Map, Pencil, Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import NewTourDialog from '@/components/NewTourDialog';
import { ApiError } from '@/lib/api';
import {
  archiveTour,
  createTour,
  duplicateTour,
  listTours,
  restoreTour,
  tourDates,
  tourMeta,
  tourPrice,
  type AdminTourListItem,
  type TourCreateInput,
  type TourStatus,
  type TourStatusFilter,
} from '@/lib/tours';

const tabs: { value: TourStatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'archived', label: 'Archived' },
];

const statusLabels: Record<TourStatus, string> = {
  published: 'Published',
  draft: 'Draft',
  archived: 'Archived',
};

const statusStyles: Record<TourStatus, string> = {
  published: 'bg-emerald-100 text-emerald-900',
  draft: 'bg-slate-200 text-slate-700',
  archived: 'bg-amber-100 text-amber-900',
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'TOUR_NOT_FOUND') return 'That tour no longer exists.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

function StatusBadge({ status }: { status: TourStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[status]}`}>
      {statusLabels[status]}
    </span>
  );
}

export default function Tours() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<TourStatusFilter>('all');
  const [items, setItems] = useState<AdminTourListItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newTourOpen, setNewTourOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminTourListItem | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setItems(null);
    try {
      const result = await listTours(status);
      if (currentRequest !== requestId.current) return;
      setItems(result);
      setLoadError(null);
    } catch (error) {
      if (currentRequest !== requestId.current) return;
      setLoadError(errorMessage(error));
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  function openNewTour() {
    setCreateError(null);
    setNewTourOpen(true);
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

  async function handleDuplicate(tour: AdminTourListItem) {
    const key = `duplicate:${tour.id}`;
    setActionBusy(key);
    try {
      const copy = await duplicateTour(tour.id);
      toast.success('Tour duplicated', {
        action: { label: 'Open', onClick: () => navigate(`/tours/${copy.id}`) },
      });
      await load();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setActionBusy(null);
    }
  }

  async function undoArchive(tour: AdminTourListItem) {
    try {
      await restoreTour(tour.id);
      toast.success('Tour restored');
      await load();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;

    const tour = deleteTarget;
    setActionBusy(`delete:${tour.id}`);
    try {
      await archiveTour(tour.id);
      setDeleteTarget(null);
      toast.success('Tour archived', {
        duration: 8_000,
        action: { label: 'Undo', onClick: () => void undoArchive(tour) },
      });
      await load();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setActionBusy(null);
    }
  }

  const filteredEmptyTitle =
    status === 'published' ? 'No published tours' : status === 'draft' ? 'No draft tours' : 'No archived tours';

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tours</h1>
          <p className="mt-2 text-muted">Create and manage the tours shown on the website.</p>
        </div>
        <button
          type="button"
          onClick={openNewTour}
          className="inline-flex items-center gap-2 rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          <Plus size={17} /> New tour
        </button>
      </div>

      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Tour status">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={status === tab.value}
            onClick={() => setStatus(tab.value)}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
              status === tab.value ? 'border-blue text-blue' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-5 overflow-x-auto rounded-lg border border-line bg-white">
        {loadError ? (
          <div className="p-6 text-sm" role="alert">
            <p className="text-red-800">{loadError}</p>
            <button type="button" onClick={() => void load()} className="mt-3 text-blue underline">
              Try again
            </button>
          </div>
        ) : !items ? (
          <p className="p-6 text-sm text-muted">Loading tours…</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="rounded-full bg-paper p-4 text-muted">
              <Map size={26} aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">{status === 'all' ? 'No tours yet' : filteredEmptyTitle}</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              {status === 'all'
                ? 'Create a tour and it will appear here. You can save it as a draft until it’s ready.'
                : 'Tours with this status will appear here.'}
            </p>
            <button
              type="button"
              onClick={openNewTour}
              className="mt-5 rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Create your first tour
            </button>
          </div>
        ) : (
          <table className="w-full min-w-4xl text-left text-sm">
            <thead className="bg-paper text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Tour</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium">Dates</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((tour) => {
                const duplicating = actionBusy === `duplicate:${tour.id}`;
                return (
                  <tr key={tour.id} className="border-t border-line">
                    <td className="px-4 py-3">
                      <div className="flex min-w-64 items-center gap-3">
                        {tour.coverUrl ? (
                          <img
                            src={tour.coverUrl}
                            alt=""
                            className="h-12 w-16 shrink-0 rounded-md bg-paper object-cover"
                          />
                        ) : (
                          <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-md bg-paper text-muted">
                            <Image size={20} aria-hidden="true" />
                          </span>
                        )}
                        <div>
                          <p className="font-medium">{tour.nameEn}</p>
                          <p className="mt-0.5 text-xs text-muted">{tourMeta(tour.region, tour.days)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={tour.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{tourPrice(tour.priceFromCents)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {tourDates(tour.nextDepartureDate, tour.upcomingDepartureCount)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/tours/${tour.id}`)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-paper"
                        >
                          <Pencil size={14} /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy !== null}
                          onClick={() => void handleDuplicate(tour)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-paper disabled:opacity-50"
                        >
                          <Copy size={14} /> {duplicating ? 'Duplicating…' : 'Duplicate'}
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy !== null}
                          onClick={() => setDeleteTarget(tour)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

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

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this tour?"
        description="This tour will be hidden from the site. Existing bookings are kept, and you can restore it with Undo."
        confirmLabel="Delete tour"
        busy={deleteTarget !== null && actionBusy === `delete:${deleteTarget.id}`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </section>
  );
}

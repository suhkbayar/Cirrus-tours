import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router';
import { toast } from 'sonner';
import BasicsSection from '@/components/tour-editor/BasicsSection';
import DeparturesSection from '@/components/tour-editor/DeparturesSection';
import EditorHeader, { type EditorBusy, type SaveState } from '@/components/tour-editor/EditorHeader';
import InclusionsSection from '@/components/tour-editor/InclusionsSection';
import ItinerarySection from '@/components/tour-editor/ItinerarySection';
import PhotosSection from '@/components/tour-editor/PhotosSection';
import PreviewPanel from '@/components/tour-editor/PreviewPanel';
import PricingSection from '@/components/tour-editor/PricingSection';
import PublishChecklist from '@/components/tour-editor/PublishChecklist';
import StaleDialog from '@/components/tour-editor/StaleDialog';
import UnsavedDialog from '@/components/tour-editor/UnsavedDialog';
import VideoSection from '@/components/tour-editor/VideoSection';
import { ApiError } from '@/lib/api';
import {
  clientErrors,
  draftToPayload,
  fieldTargetIds,
  firstErrorPath,
  getTour,
  isDirty,
  publishTour,
  pruneErrors,
  saveTour,
  toDraft,
  unpublishTour,
  type AdminDeparture,
  type AdminTour,
  type AdminTourPhoto,
  type FieldErrors,
  type Lang,
  type TourDraft,
} from '@/lib/tour-editor';

type Phase = { kind: 'loading' } | { kind: 'error'; message: string; notFound: boolean } | { kind: 'ready' };

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}

/** Scrolls to the field at `path` (or its language wrapper, or its section) and focuses it. */
function jumpTo(path: string) {
  window.setTimeout(() => {
    for (const id of fieldTargetIds(path)) {
      const element = document.getElementById(id);
      if (!element) continue;
      element.scrollIntoView({ block: 'center' });
      const focusable = element.matches('input, select, textarea, button')
        ? element
        : element.querySelector<HTMLElement>('input, select, textarea, button');
      (focusable ?? element).focus({ preventScroll: true });
      return;
    }
  }, 60);
}

export default function TourEditor() {
  const { id = '' } = useParams();
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [tour, setTour] = useState<AdminTour | null>(null);
  const [draft, setDraft] = useState<TourDraft | null>(null);
  const [saved, setSaved] = useState<TourDraft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [checklist, setChecklist] = useState<FieldErrors | null>(null);
  const [busy, setBusy] = useState<EditorBusy>(null);
  const [stale, setStale] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [previewLang, setPreviewLang] = useState<Lang>('en');
  const requestId = useRef(0);

  const dirty = draft !== null && saved !== null && isDirty(draft, saved);

  const applyTour = useCallback((next: AdminTour) => {
    const nextDraft = toDraft(next);
    setTour(next);
    setDraft(nextDraft);
    setSaved(nextDraft);
  }, []);

  const load = useCallback(
    async (quiet = false) => {
      const current = ++requestId.current;
      if (quiet) setReloading(true);
      else setPhase({ kind: 'loading' });
      try {
        const result = await getTour(id);
        if (current !== requestId.current) return;
        applyTour(result);
        setErrors({});
        setChecklist(null);
        setStale(false);
        setPhase({ kind: 'ready' });
      } catch (error) {
        if (current !== requestId.current) return;
        if (quiet) {
          toast.error(messageOf(error));
        } else {
          setPhase({
            kind: 'error',
            message: error instanceof ApiError && error.code === 'TOUR_NOT_FOUND' ? 'This tour does not exist.' : messageOf(error),
            notFound: error instanceof ApiError && error.code === 'TOUR_NOT_FOUND',
          });
        }
      } finally {
        if (current === requestId.current) setReloading(false);
      }
    },
    [applyTour, id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Closing the tab or reloading the page.
  useEffect(() => {
    if (!dirty) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // Navigating inside the app. Not while saving, and not to the same page.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && busy === null && currentLocation.pathname !== nextLocation.pathname,
  );

  function edit(patch: Partial<TourDraft>) {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    setErrors((current) => pruneErrors(current, draft, next));
  }

  function showErrors(fields: FieldErrors) {
    setErrors(fields);
    setMobilePreview(false);
    const first = firstErrorPath(fields);
    if (first) jumpTo(first);
  }

  /** Saves the draft. Returns the saved tour, or null when nothing was saved (the reason is already shown). */
  async function persist(): Promise<AdminTour | null> {
    if (!tour || !draft) return null;

    const local = clientErrors(draft);
    if (Object.keys(local).length > 0) {
      showErrors(local);
      toast.error('Fix the highlighted fields, then save again.');
      return null;
    }

    try {
      const updated = await saveTour(tour.id, draftToPayload(draft, tour.updatedAt));
      applyTour(updated);
      setErrors({});
      return updated;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'STALE_TOUR') {
        setStale(true);
      } else if (error instanceof ApiError && error.status === 422 && error.fields) {
        showErrors(error.fields);
        toast.error(error.code === 'VALIDATION_FAILED' ? 'Some fields need attention.' : error.message);
      } else {
        toast.error(messageOf(error));
      }
      return null;
    }
  }

  /** The saving states disable the form, which drops keyboard focus; put it back afterwards. */
  async function withBusy(state: Exclude<EditorBusy, null>, work: () => Promise<void>) {
    if (busy) return;
    const focusedId = document.activeElement?.id;
    setBusy(state);
    try {
      await work();
    } finally {
      setBusy(null);
      if (focusedId) window.setTimeout(() => document.getElementById(focusedId)?.focus({ preventScroll: true }), 0);
    }
  }

  const save = () =>
    withBusy('saving', async () => {
      if (await persist()) toast.success('Changes saved');
    });

  const publish = () =>
    withBusy('publishing', async () => {
      if (!tour) return;
      setChecklist(null);

      let current: AdminTour | null = tour;
      if (dirty) current = await persist();
      if (!current) return;

      try {
        applyTour(await publishTour(current.id));
        setErrors({});
        toast.success('Tour published');
      } catch (error) {
        if (error instanceof ApiError && error.code === 'NOT_PUBLISHABLE' && error.fields) {
          setChecklist(error.fields);
          setErrors(error.fields);
          toast.error('This tour can’t be published yet.');
          window.setTimeout(() => document.getElementById('publish-checklist')?.scrollIntoView({ block: 'center' }), 60);
        } else if (error instanceof ApiError && error.status === 409 && error.code === 'STALE_TOUR') {
          setStale(true);
        } else {
          toast.error(messageOf(error));
        }
      }
    });

  const unpublish = () =>
    withBusy('unpublishing', async () => {
      if (!tour) return;
      try {
        // Only the tour record is replaced: unsaved edits in the draft stay.
        setTour(await unpublishTour(tour.id));
        toast.success('Tour unpublished. It is a draft again and no longer on the website.');
      } catch (error) {
        toast.error(messageOf(error));
      }
    });

  function changeDepartures(departures: AdminDeparture[]) {
    setTour((current) => (current ? { ...current, departures } : current));
  }

  /**
   * Photos are saved by their own requests. A removed photo is already gone from the days that showed it on the server
   * (FK set null), so the days here drop it too: in the draft and the saved copy alike, which keeps the dirty flag as is.
   */
  function changePhotos(photos: AdminTourPhoto[]) {
    const kept = new Set(photos.map((photo) => photo.id));
    const orphaned = (photoId: string | null) => photoId !== null && !kept.has(photoId);
    const clearDraft = (value: TourDraft | null) =>
      value && value.itinerary.some((day) => orphaned(day.photoId))
        ? { ...value, itinerary: value.itinerary.map((day) => (orphaned(day.photoId) ? { ...day, photoId: null } : day)) }
        : value;
    setTour((current) =>
      current
        ? {
            ...current,
            photos,
            itinerary: current.itinerary.map((day) => (orphaned(day.photoId) ? { ...day, photoId: null } : day)),
          }
        : current,
    );
    setDraft(clearDraft);
    setSaved(clearDraft);
  }

  if (phase.kind === 'loading') {
    return (
      <p role="status" className="text-sm text-muted">
        Loading tour…
      </p>
    );
  }

  if (phase.kind === 'error' || !tour || !draft || !saved) {
    const message = phase.kind === 'error' ? phase.message : 'Something went wrong.';
    return (
      <section role="alert" className="max-w-lg">
        <h1 className="text-xl font-semibold tracking-tight">{phase.kind === 'error' && phase.notFound ? 'Tour not found' : 'Could not load the tour'}</h1>
        <p className="mt-2 text-sm text-muted">{message}</p>
        <div className="mt-4 flex gap-3">
          {!(phase.kind === 'error' && phase.notFound) && (
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Try again
            </button>
          )}
          <Link to="/tours" className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper">
            Back to tours
          </Link>
        </div>
      </section>
    );
  }

  const saveState: SaveState = busy === 'saving' || busy === 'publishing' ? 'saving' : dirty ? 'dirty' : 'saved';

  return (
    <div>
      <EditorHeader
        title={draft.nameEn.trim()}
        status={tour.status}
        saveState={saveState}
        busy={busy}
        previewOpen={mobilePreview}
        onTogglePreview={() => setMobilePreview((value) => !value)}
        onSave={() => void save()}
        onPublish={() => void publish()}
        onUnpublish={() => void unpublish()}
      />

      {checklist && (
        <div id="publish-checklist">
          <PublishChecklist fields={checklist} onJump={jumpTo} onDismiss={() => setChecklist(null)} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className={mobilePreview ? 'hidden lg:block' : undefined}>
          <fieldset disabled={busy !== null} className="m-0 min-w-0 space-y-5 border-0 p-0">
            <legend className="sr-only">Tour details</legend>
            <BasicsSection draft={draft} errors={errors} itineraryCount={draft.itinerary.length} onChange={edit} />
            <PhotosSection tourId={tour.id} photos={tour.photos} errors={errors} onChange={changePhotos} />
            <VideoSection
              tourId={tour.id}
              featured={draft.featured}
              video={tour.video}
              onFeaturedChange={(featured) => edit({ featured })}
              onVideoChange={(video) => setTour((current) => (current ? { ...current, video } : current))}
            />
            <PricingSection price={draft.price} errors={errors} onChange={(price) => edit({ price })} />
            <ItinerarySection
              days={draft.itinerary}
              photos={tour.photos}
              errors={errors}
              onChange={(itinerary) => edit({ itinerary })}
            />
            <InclusionsSection
              items={draft.inclusions}
              errors={errors}
              onChange={(inclusions) => edit({ inclusions })}
            />
            <DeparturesSection tourId={tour.id} departures={tour.departures} onChange={changeDepartures} />
          </fieldset>
        </div>

        <div className={mobilePreview ? undefined : 'hidden lg:block'}>
          <div className="lg:sticky lg:top-28">
            <PreviewPanel
              draft={draft}
              tour={tour}
              status={tour.status}
              lang={previewLang}
              onLangChange={setPreviewLang}
            />
          </div>
        </div>
      </div>

      <StaleDialog open={stale} busy={reloading} onReload={() => void load(true)} />
      <UnsavedDialog
        open={blocker.state === 'blocked'}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </div>
  );
}

import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { ApiError } from '@/lib/api';
import { fieldError, moveItem, type AdminTourPhoto, type FieldErrors } from '@/lib/tour-editor';
import { UPLOAD_HELP, UploadError, deletePhoto, reorderPhotos, updatePhoto, uploadPhoto, type UploadStage } from '@/lib/upload-photo';
import PhotoTile from './PhotoTile';
import { cardClass, sectionTitleClass } from './styles';

type PhotosSectionProps = {
  tourId: string;
  photos: AdminTourPhoto[];
  errors: FieldErrors;
  /** Photo changes go straight to the API (like departures), so the page just takes over the new list. */
  onChange: (photos: AdminTourPhoto[]) => void;
};

type UploadEntry = {
  key: number;
  name: string;
  stage: UploadStage | 'waiting';
  percent: number;
  error: string | null;
};

const stageLabels: Record<UploadEntry['stage'], string> = {
  waiting: 'Waiting',
  preparing: 'Resizing',
  uploading: 'Uploading',
  saving: 'Saving',
};

function describe(error: unknown): string {
  if (error instanceof UploadError || error instanceof ApiError) return error.message;
  return 'Something went wrong. Try again.';
}

/** Photos of the tour: drop or browse to upload, drag to reorder (the first is the cover), alt text, remove. */
export default function PhotosSection({ tourId, photos, errors, onChange }: PhotosSectionProps) {
  const listError = fieldError(errors, 'photos');
  const [entries, setEntries] = useState<UploadEntry[]>([]);
  const [status, setStatus] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<AdminTourPhoto | null>(null);
  const [removing, setRemoving] = useState(false);

  // Uploads finish long after the render that started them; they must append to the latest list.
  const latest = useRef(photos);
  latest.current = photos;
  const queue = useRef<Promise<void>>(Promise.resolve());
  const nextKey = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const uploading = entries.some((entry) => entry.error === null);
  const sortable = !uploading && !reordering && !removing;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function patchEntry(key: number, patch: Partial<UploadEntry>) {
    setEntries((current) => current.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry)));
  }

  async function uploadOne(file: File, key: number) {
    try {
      const photo = await uploadPhoto(file, tourId, {
        onProgress: ({ stage, percent }) => patchEntry(key, { stage, percent }),
      });
      onChange([...latest.current, photo]);
      setEntries((current) => current.filter((entry) => entry.key !== key));
      setStatus(`${file.name} uploaded.`);
    } catch (error) {
      const message = describe(error);
      patchEntry(key, { error: message });
      setStatus(`${file.name} failed: ${message}`);
    }
  }

  function addFiles(files: File[]) {
    if (files.length === 0 || reordering || removing) return;
    const added = files.map((file) => ({ file, key: nextKey.current++ }));
    setEntries((current) => [
      ...current,
      ...added.map(({ file, key }) => ({ key, name: file.name, stage: 'waiting' as const, percent: 0, error: null })),
    ]);
    setStatus(`Uploading ${files.length} ${files.length === 1 ? 'photo' : 'photos'}.`);
    // One at a time: the server appends each photo after the last one, and bandwidth is shared anyway.
    for (const { file, key } of added) {
      queue.current = queue.current.then(() => uploadOne(file, key));
    }
  }

  function onBrowse(event: ChangeEvent<HTMLInputElement>) {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = '';
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragOver(false);
    addFiles(Array.from(event.dataTransfer.files));
  }

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id || !sortable) return;
    const before = latest.current;
    const from = before.findIndex((photo) => photo.id === active.id);
    const to = before.findIndex((photo) => photo.id === over.id);
    if (from < 0 || to < 0) return;

    const moved = moveItem(before, from, to).map((photo, position) => ({ ...photo, position }));
    onChange(moved);
    setReordering(true);
    try {
      onChange(await reorderPhotos(tourId, moved.map((photo) => photo.id)));
      setStatus(`Photo moved to position ${to + 1}.${to === 0 ? ' It is now the cover.' : ''}`);
    } catch (error) {
      onChange(before);
      toast.error(`Could not save the new order. ${describe(error)}`);
    } finally {
      setReordering(false);
    }
  }

  async function saveAlt(photo: AdminTourPhoto, patch: { altEn?: string; altMn?: string | null }) {
    try {
      const saved = await updatePhoto(photo.id, patch);
      onChange(latest.current.map((current) => (current.id === photo.id ? { ...current, ...saved } : current)));
      return true;
    } catch (error) {
      toast.error(describe(error));
      return false;
    }
  }

  async function confirmRemove() {
    if (!removeTarget || removing) return;
    setRemoving(true);
    try {
      await deletePhoto(removeTarget.id);
      onChange(latest.current.filter((photo) => photo.id !== removeTarget.id).map((photo, position) => ({ ...photo, position })));
      setStatus('Photo removed.');
      toast.success('Photo removed');
      setRemoveTarget(null);
    } catch (error) {
      toast.error(describe(error));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <section id="section-photos" tabIndex={-1} aria-labelledby="photos-title" className={cardClass}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="photos-title" className={sectionTitleClass}>
          Photos · {photos.length}
        </h2>
        <p className="text-xs text-muted">The first photo is the cover. Drag the grip to reorder.</p>
      </div>

      {listError && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {listError}
        </p>
      )}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`mt-4 flex flex-col items-center gap-1 rounded-lg border border-dashed p-5 text-center text-sm ${
          dragOver ? 'border-blue bg-blue/5' : 'border-line bg-paper/60'
        }`}
      >
        <ImagePlus size={22} className="text-muted" aria-hidden="true" />
        <p>
          Drag photos here, or{' '}
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={reordering || removing}
            className="font-medium text-blue underline underline-offset-2 hover:text-navy disabled:opacity-50"
          >
            browse
          </button>
          .
        </p>
        <p className="text-xs text-muted">{UPLOAD_HELP} We resize and compress automatically.</p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png"
          multiple
          tabIndex={-1}
          aria-label="Choose photos to upload"
          onChange={onBrowse}
          className="sr-only"
        />
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>

      {entries.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="Uploads">
          {entries.map((entry) => (
            <li key={entry.key} className="rounded-md border border-line px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{entry.name}</span>
                {entry.error ? (
                  <button
                    type="button"
                    onClick={() => setEntries((current) => current.filter((item) => item.key !== entry.key))}
                    aria-label={`Dismiss ${entry.name}`}
                    className="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted hover:bg-paper hover:text-ink"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                ) : (
                  <span className="shrink-0 text-xs text-muted">
                    {stageLabels[entry.stage]}
                    {entry.stage === 'uploading' ? ` ${entry.percent}%` : '…'}
                  </span>
                )}
              </div>
              {entry.error ? (
                <p className="mt-1 text-xs text-red-700">{entry.error}</p>
              ) : (
                <div
                  role="progressbar"
                  aria-label={`Upload progress for ${entry.name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={entry.stage === 'uploading' ? entry.percent : undefined}
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper"
                >
                  <div
                    className="h-full bg-blue transition-[width]"
                    style={{ width: `${entry.stage === 'uploading' ? entry.percent : entry.stage === 'saving' ? 100 : 3}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {photos.length === 0 ? (
        entries.length === 0 && <p className="mt-4 text-sm text-muted">This tour has no photos yet.</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => void onDragEnd(event)}>
          <SortableContext items={photos.map((photo) => photo.id)} strategy={rectSortingStrategy}>
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {photos.map((photo, index) => (
                <PhotoTile
                  key={photo.id}
                  photo={photo}
                  index={index}
                  error={fieldError(errors, `photos.${index}.altEn`)}
                  sortable={sortable}
                  onSave={saveAlt}
                  onRemove={setRemoveTarget}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      <ConfirmDialog
        open={removeTarget !== null}
        title="Remove this photo?"
        description="The photo is deleted from this tour and from storage. Itinerary days that show it will have no photo."
        confirmLabel="Remove photo"
        busy={removing}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => void confirmRemove()}
      />
    </section>
  );
}

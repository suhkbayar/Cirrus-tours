import { useEffect, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, X } from 'lucide-react';
import { fieldDomId, type AdminTourPhoto } from '@/lib/tour-editor';
import { inputClass, labelClass } from './styles';

type PhotoTileProps = {
  photo: AdminTourPhoto;
  index: number;
  /** A server or client error for this photo's English alt text (`photos.<i>.altEn`). */
  error?: string;
  /** False while an upload, a reorder or a delete is running: the grip does nothing then. */
  sortable: boolean;
  /** Saves an alt text change; resolves to false when it failed, so the field goes back to the stored text. */
  onSave: (photo: AdminTourPhoto, patch: { altEn?: string; altMn?: string | null }) => Promise<boolean>;
  onRemove: (photo: AdminTourPhoto) => void;
};

/** One photo in the grid: the picture (with a "Cover" badge on the first), a drag grip, ✕, and the alt text fields. */
export default function PhotoTile({ photo, index, error, sortable, onSave, onRemove }: PhotoTileProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: photo.id,
    disabled: !sortable,
  });
  const [altEn, setAltEn] = useState(photo.altEn);
  const [altMn, setAltMn] = useState(photo.altMn ?? '');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => setAltEn(photo.altEn), [photo.altEn]);
  useEffect(() => setAltMn(photo.altMn ?? ''), [photo.altMn]);

  async function saveEn() {
    const next = altEn.trim();
    if (next === photo.altEn) {
      setAltEn(photo.altEn);
      setLocalError(null);
      return;
    }
    if (!next) {
      setLocalError('Alt text cannot be empty.');
      setAltEn(photo.altEn);
      return;
    }
    setLocalError(null);
    if (!(await onSave(photo, { altEn: next }))) setAltEn(photo.altEn);
  }

  async function saveMn() {
    const next = altMn.trim();
    if (next === (photo.altMn ?? '')) {
      setAltMn(photo.altMn ?? '');
      return;
    }
    if (!(await onSave(photo, { altMn: next || null }))) setAltMn(photo.altMn ?? '');
  }

  const shownError = localError ?? error;
  const enId = fieldDomId(`photos.${index}.altEn`);
  const mnId = fieldDomId(`photos.${index}.altMn`);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`min-w-0 rounded-lg border border-line bg-white p-2 ${isDragging ? 'z-10 opacity-80 shadow-lg' : ''}`}
    >
      <div className="relative aspect-4/3 overflow-hidden rounded-md bg-paper">
        <img src={photo.url} alt={photo.altEn} loading="lazy" draggable={false} className="size-full object-cover" />
        {index === 0 && (
          <span className="absolute top-2 left-2 rounded bg-navy/85 px-2 py-0.5 text-xs font-medium text-white">Cover</span>
        )}
        <button
          type="button"
          ref={setActivatorNodeRef}
          disabled={!sortable}
          aria-label={`Reorder photo ${index + 1}. Press space, then use the arrow keys.`}
          className="absolute bottom-2 left-2 inline-flex size-8 cursor-grab touch-none items-center justify-center rounded-md bg-white/90 text-ink shadow hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onRemove(photo)}
          aria-label={`Remove photo ${index + 1}`}
          className="absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-md bg-white/90 text-ink shadow hover:bg-white hover:text-red-700"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2 space-y-2">
        <div>
          <label htmlFor={enId} className={`${labelClass} text-xs`}>
            Alt text (EN), required for publishing
          </label>
          <input
            id={enId}
            value={altEn}
            maxLength={300}
            aria-invalid={shownError ? true : undefined}
            aria-describedby={shownError ? `${enId}-error` : undefined}
            onChange={(event) => setAltEn(event.target.value)}
            onBlur={() => void saveEn()}
            className={`${inputClass} mt-1 py-1.5`}
          />
          {shownError && (
            <p id={`${enId}-error`} role="alert" className="mt-1 text-xs text-red-700">
              {shownError}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={mnId} className={`${labelClass} text-xs`}>
            Alt text (MN), optional
          </label>
          <input
            id={mnId}
            value={altMn}
            maxLength={300}
            onChange={(event) => setAltMn(event.target.value)}
            onBlur={() => void saveMn()}
            className={`${inputClass} mt-1 py-1.5`}
          />
        </div>
      </div>
    </li>
  );
}

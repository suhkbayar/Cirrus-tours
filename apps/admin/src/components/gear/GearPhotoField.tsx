import { useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import { UPLOAD_HELP } from '@/lib/upload-photo';
import { gearErrorMessage, isStale, replaceGearPhoto, type GearUploadStage } from './gear-api';
import type { AdminGearItem } from './gear-model';

type GearPhotoFieldProps = {
  /** The saved item; null while creating, when there is nothing to upload to yet. */
  item: AdminGearItem | null;
  /** True while the drawer is saving something else. */
  disabled?: boolean;
  /** The photo is stored and saved on the item: hand the item back to the page. */
  onSaved: (item: AdminGearItem) => void;
  /** Another editor saved the item first; the drawer shows its reload notice. */
  onStale: () => void;
};

const stageLabels: Record<GearUploadStage, string> = {
  preparing: 'Resizing',
  uploading: 'Uploading',
  saving: 'Saving',
};

/**
 * The item's single photo. The photo can only be uploaded once the item exists (files go under gear/<id>/), and it is
 * saved on the item right away; the form's other fields are not part of that save.
 */
export default function GearPhotoField({ item, disabled, onSaved, onStale }: GearPhotoFieldProps) {
  const [progress, setProgress] = useState<{ stage: GearUploadStage; percent: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = progress !== null;

  async function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !item || busy) return;

    setError(null);
    setProgress({ stage: 'preparing', percent: 0 });
    try {
      const saved = await replaceGearPhoto(file, item, {
        onProgress: (stage, percent) => setProgress({ stage, percent }),
      });
      onSaved(saved);
      setStatus(`${file.name} uploaded.`);
    } catch (failure) {
      if (isStale(failure)) onStale();
      setError(gearErrorMessage(failure));
    } finally {
      setProgress(null);
    }
  }

  const photoUrl = item?.photoUrl ?? '';

  return (
    <div>
      <p className="text-sm font-medium">Photo</p>
      <div className="mt-2 flex items-start gap-4">
        <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-paper text-muted">
          {photoUrl ? (
            <img src={photoUrl} alt={item ? `Photo of ${item.nameEn}` : ''} className="size-full object-cover" />
          ) : (
            <ImagePlus size={24} aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 text-sm">
          {item ? (
            <>
              <button
                type="button"
                disabled={disabled || busy}
                onClick={() => fileInput.current?.click()}
                className="rounded-md border border-line bg-white px-3 py-1.5 font-medium hover:bg-paper disabled:opacity-50"
              >
                {busy ? `${stageLabels[progress.stage]}${progress.stage === 'uploading' ? ` ${progress.percent}%` : '…'}` : photoUrl ? 'Replace photo' : 'Upload photo'}
              </button>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png"
                tabIndex={-1}
                aria-label="Choose a photo to upload"
                onChange={(event) => void onPick(event)}
                className="sr-only"
              />
              <p className="mt-2 text-xs text-muted">
                {UPLOAD_HELP} We resize and compress automatically. The photo is saved as soon as it is uploaded.
              </p>
            </>
          ) : (
            <p className="text-xs text-muted">
              Save the item first, then upload its photo here. An item needs a photo before it can be switched on.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-xs text-red-700">
              {error}
            </p>
          )}
          <p role="status" aria-live="polite" className="sr-only">
            {status}
          </p>
        </div>
      </div>
    </div>
  );
}

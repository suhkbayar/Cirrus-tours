import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Film, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { ApiError } from '@/lib/api';
import type { TourVideoDTO } from '@/lib/tour-editor';
import { UploadError } from '@/lib/upload-photo';
import {
  VIDEO_HELP,
  VIDEO_WARN_BYTES,
  deleteVideo,
  formatMegabytes,
  uploadVideo,
  type VideoUploadStage,
} from '@/lib/upload-video';
import { cardClass, labelClass, secondaryButtonClass, sectionTitleClass } from './styles';

type VideoSectionProps = {
  tourId: string;
  featured: boolean;
  video: TourVideoDTO | null;
  /** Part of the draft: saved with "Save changes". */
  onFeaturedChange: (featured: boolean) => void;
  /** The clip is saved by its own requests, so the page just takes over the new value. */
  onVideoChange: (video: TourVideoDTO | null) => void;
};

type Upload = { name: string; stage: VideoUploadStage; percent: number } | null;

const stageLabels: Record<VideoUploadStage, string> = {
  preparing: 'Reading the video',
  uploading: 'Uploading',
  saving: 'Saving',
};

function describe(error: unknown): string {
  if (error instanceof UploadError || error instanceof ApiError) return error.message;
  return 'Something went wrong. Try again.';
}

/** The home page carousel: whether the tour is in it, and the looping clip its card plays. */
export default function VideoSection({ tourId, featured, video, onFeaturedChange, onVideoChange }: VideoSectionProps) {
  const [upload, setUpload] = useState<Upload>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = upload !== null || removing;

  async function start(file: File | undefined) {
    if (!file || busy) return;
    setError(null);
    if (file.size > VIDEO_WARN_BYTES) {
      toast.warning(`This video is ${formatMegabytes(file.size)}. It will load slowly on phones; under 15 MB is better.`);
    }
    setUpload({ name: file.name, stage: 'preparing', percent: 0 });
    setStatus(`Uploading ${file.name}.`);
    try {
      const saved = await uploadVideo(file, tourId, {
        onProgress: ({ stage, percent }) => setUpload({ name: file.name, stage, percent }),
      });
      onVideoChange(saved);
      setStatus(`${file.name} uploaded.`);
      toast.success(video ? 'Video replaced' : 'Video added');
    } catch (failure) {
      const message = describe(failure);
      setError(message);
      setStatus(`${file.name} failed: ${message}`);
    } finally {
      setUpload(null);
    }
  }

  function onBrowse(event: ChangeEvent<HTMLInputElement>) {
    void start(event.target.files?.[0]);
    event.target.value = '';
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragOver(false);
    void start(event.dataTransfer.files[0]);
  }

  async function remove() {
    if (removing) return;
    setRemoving(true);
    try {
      await deleteVideo(tourId);
      onVideoChange(null);
      setStatus('Video removed.');
      toast.success('Video removed');
      setConfirmRemove(false);
    } catch (failure) {
      toast.error(describe(failure));
    } finally {
      setRemoving(false);
    }
  }

  const browseButton = (label: string) => (
    <button type="button" onClick={() => fileInput.current?.click()} disabled={busy} className={secondaryButtonClass}>
      {video ? <RefreshCw size={14} aria-hidden="true" /> : <Film size={14} aria-hidden="true" />}
      {label}
    </button>
  );

  return (
    <section id="section-video" tabIndex={-1} aria-labelledby="video-title" className={cardClass}>
      <h2 id="video-title" className={sectionTitleClass}>
        Home page carousel
      </h2>

      <label className="mt-4 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={featured}
          onChange={(event) => onFeaturedChange(event.target.checked)}
          className="mt-0.5 size-4 accent-blue"
        />
        <span>
          <span className={labelClass}>Show in “Find your Mongolia” on the home page</span>
          <span className="block text-xs text-muted">
            Only published tours appear, in the order of the tours list. Saved with “Save changes”.
          </span>
        </span>
      </label>

      <div className="mt-5">
        <p className={labelClass}>Card video</p>
        <p className="text-xs text-muted">
          A silent clip that loops on the tour’s card. It is saved as soon as it uploads. {featured && !video && 'Without one, the card shows the cover photo.'}
        </p>

        {video ? (
          <div className="mt-3 flex flex-wrap items-end gap-4">
            <video
              key={video.url}
              src={video.url}
              poster={video.posterUrl}
              muted
              loop
              autoPlay
              playsInline
              aria-label="Card video preview"
              className="aspect-[4/5] w-44 rounded-lg bg-paper object-cover"
            />
            <div className="flex flex-wrap gap-2">
              {browseButton('Replace video')}
              <button type="button" onClick={() => setConfirmRemove(true)} disabled={busy} className={secondaryButtonClass}>
                <Trash2 size={14} aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`mt-3 flex flex-col items-center gap-2 rounded-lg border border-dashed p-5 text-center text-sm ${
              dragOver ? 'border-blue bg-blue/5' : 'border-line bg-paper/60'
            }`}
          >
            <p>Drag a video here, or</p>
            {browseButton('Choose video')}
          </div>
        )}
        <p className="mt-2 text-xs text-muted">{VIDEO_HELP}</p>

        <input
          ref={fileInput}
          type="file"
          accept="video/mp4,.mp4"
          tabIndex={-1}
          aria-label="Choose a video to upload"
          onChange={onBrowse}
          className="sr-only"
        />
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>

      {upload && (
        <div className="mt-3 rounded-md border border-line px-3 py-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate">{upload.name}</span>
            <span className="shrink-0 text-xs text-muted">
              {stageLabels[upload.stage]}
              {upload.stage === 'uploading' ? ` ${upload.percent}%` : '…'}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`Upload progress for ${upload.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={upload.stage === 'uploading' ? upload.percent : undefined}
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper"
          >
            <div
              className="h-full bg-blue transition-[width]"
              style={{ width: `${upload.stage === 'uploading' ? upload.percent : upload.stage === 'saving' ? 100 : 3}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={confirmRemove}
        title="Remove this video?"
        description="The video is deleted from this tour and from storage. The card shows the cover photo instead."
        confirmLabel="Remove video"
        busy={removing}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}

import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router';
import type { TourStatus } from '@/lib/tours';
import { statusLabels, statusStyles } from './styles';

export type SaveState = 'saved' | 'dirty' | 'saving';
export type EditorBusy = 'saving' | 'publishing' | 'unpublishing' | null;

type EditorHeaderProps = {
  title: string;
  status: TourStatus;
  saveState: SaveState;
  busy: EditorBusy;
  previewOpen: boolean;
  onTogglePreview: () => void;
  onSave: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
};

const saveLabels: Record<SaveState, string> = {
  saved: 'All changes saved',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
};

export default function EditorHeader({
  title,
  status,
  saveState,
  busy,
  previewOpen,
  onTogglePreview,
  onSave,
  onPublish,
  onUnpublish,
}: EditorHeaderProps) {
  const working = busy !== null;
  const published = status === 'published';

  return (
    <header className="sticky top-0 z-20 -mx-1 mb-5 border-b border-line bg-paper/95 px-1 py-3 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          to="/tours"
          aria-label="Back to tours"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-line bg-white hover:bg-paper"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>

        <div className="min-w-0 flex-1 basis-48">
          <h1 className={`truncate text-xl font-semibold tracking-tight ${title ? '' : 'text-muted'}`}>
            {title || 'Untitled tour'}
          </h1>
          <p
            role="status"
            aria-live="polite"
            className={`text-xs ${saveState === 'dirty' ? 'font-medium text-amber-800' : 'text-muted'}`}
          >
            {saveLabels[saveState]}
          </p>
        </div>

        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[status]}`}>
          {statusLabels[status]}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePreview}
            aria-pressed={previewOpen}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-sm font-medium hover:bg-paper lg:hidden"
          >
            {previewOpen ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            {previewOpen ? 'Edit' : 'Preview'}
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={working || saveState === 'saved'}
            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-50"
          >
            {busy === 'saving' ? 'Saving…' : 'Save changes'}
          </button>

          {published ? (
            <button
              type="button"
              onClick={onUnpublish}
              disabled={working}
              className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-50"
            >
              {busy === 'unpublishing' ? 'Unpublishing…' : 'Unpublish'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onPublish}
              disabled={working}
              className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              {busy === 'publishing' ? 'Publishing…' : 'Publish'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

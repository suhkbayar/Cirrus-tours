import { AlertTriangle, X } from 'lucide-react';
import { publishChecklist, type FieldErrors } from '@/lib/tour-editor';

type PublishChecklistProps = {
  fields: FieldErrors;
  onJump: (path: string) => void;
  onDismiss: () => void;
};

/** What is still missing after a 422 NOT_PUBLISHABLE. Each item scrolls to its input. */
export default function PublishChecklist({ fields, onJump, onDismiss }: PublishChecklistProps) {
  const items = publishChecklist(fields);
  if (items.length === 0) return null;

  return (
    <div role="alert" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
          <AlertTriangle size={17} aria-hidden="true" /> Can’t publish yet. {items.length} {items.length === 1 ? 'thing needs' : 'things need'} attention:
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss the publish checklist"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-amber-900 hover:bg-amber-100"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.path}>
            <button
              type="button"
              onClick={() => onJump(item.path)}
              className="text-left text-sm text-amber-950 underline decoration-amber-400 underline-offset-2 hover:decoration-amber-900"
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

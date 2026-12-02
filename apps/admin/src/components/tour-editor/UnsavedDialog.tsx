import { useEffect, useRef } from 'react';

type UnsavedDialogProps = {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
};

/** Shown when the user navigates away inside the app with unsaved changes. Stay is the default. */
export default function UnsavedDialog({ open, onStay, onLeave }: UnsavedDialogProps) {
  const stayButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    stayButton.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onStay();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStay, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-navy/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onStay();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="unsaved-dialog-title"
        aria-describedby="unsaved-dialog-description"
        className="w-full max-w-md rounded-xl border border-line bg-white p-6 shadow-2xl"
      >
        <h2 id="unsaved-dialog-title" className="text-lg font-semibold tracking-tight">
          Leave without saving?
        </h2>
        <p id="unsaved-dialog-description" className="mt-2 text-sm leading-6 text-muted">
          You have unsaved changes to this tour. If you leave now, they will be lost.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={stayButton}
            type="button"
            onClick={onStay}
            className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Stay
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            Leave without saving
          </button>
        </div>
      </div>
    </div>
  );
}

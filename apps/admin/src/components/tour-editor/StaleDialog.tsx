import { useEffect, useRef } from 'react';

type StaleDialogProps = {
  open: boolean;
  busy?: boolean;
  onReload: () => void;
};

/** Shown on 409 STALE_TOUR. There is no cancel: overwriting someone else's changes is not an option. */
export default function StaleDialog({ open, busy = false, onReload }: StaleDialogProps) {
  const reloadButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) reloadButton.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy/45 p-4" role="presentation">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="stale-dialog-title"
        aria-describedby="stale-dialog-description"
        className="w-full max-w-md rounded-xl border border-line bg-white p-6 shadow-2xl"
      >
        <h2 id="stale-dialog-title" className="text-lg font-semibold tracking-tight">
          This tour was changed elsewhere
        </h2>
        <p id="stale-dialog-description" className="mt-2 text-sm leading-6 text-muted">
          Someone else saved this tour after you opened it. Your changes were not saved, so nothing was overwritten.
          Reload to see the latest version, then make your edits again.
        </p>
        <div className="mt-6 flex justify-end">
          <button
            ref={reloadButton}
            type="button"
            disabled={busy}
            onClick={onReload}
            className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {busy ? 'Reloading…' : 'Reload'}
          </button>
        </div>
      </div>
    </div>
  );
}

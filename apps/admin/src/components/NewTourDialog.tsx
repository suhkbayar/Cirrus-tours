import { useEffect, useState, type FormEvent } from 'react';
import { TOUR_REGIONS, type TourCreateInput } from '@/lib/tours';

type NewTourDialogProps = {
  open: boolean;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onCreate: (input: TourCreateInput) => void;
};

export default function NewTourDialog({ open, busy = false, error, onClose, onCreate }: NewTourDialogProps) {
  const [name, setName] = useState('');
  const [region, setRegion] = useState<TourCreateInput['region']>('gobi');
  const [days, setDays] = useState('1');

  function close() {
    if (busy) return;
    setName('');
    setRegion('gobi');
    setDays('1');
    onClose();
  }

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  function submit(event: FormEvent) {
    event.preventDefault();
    onCreate({ nameEn: name.trim(), region, days: Number(days) });
  }

  const field =
    'mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-navy/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-tour-title"
        className="w-full max-w-md rounded-xl border border-line bg-white p-6 shadow-2xl"
      >
        <h2 id="new-tour-title" className="text-lg font-semibold tracking-tight">
          New tour
        </h2>
        <p className="mt-1 text-sm text-muted">Start with the basics. You can add the full details next.</p>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {error}
            </p>
          )}

          <label className="block text-sm font-medium" htmlFor="new-tour-name">
            Name
            <input
              id="new-tour-name"
              autoFocus
              required
              maxLength={200}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={field}
              placeholder="Gobi Desert Odyssey"
            />
          </label>

          <label className="block text-sm font-medium" htmlFor="new-tour-region">
            Region
            <select
              id="new-tour-region"
              value={region}
              onChange={(event) => setRegion(event.target.value as TourCreateInput['region'])}
              className={field}
            >
              {TOUR_REGIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-medium" htmlFor="new-tour-days">
            Days
            <input
              id="new-tour-days"
              type="number"
              required
              min={1}
              max={60}
              step={1}
              value={days}
              onChange={(event) => setDays(event.target.value)}
              className={field}
            />
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={close}
              className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              {busy ? 'Creating…' : 'Create tour'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { ApiError } from '@/lib/api';
import {
  createDeparture,
  deleteDeparture,
  departureToForm,
  formatDate,
  formatUsd,
  parseDepartureForm,
  sortDepartures,
  updateDeparture,
  type AdminDeparture,
  type DepartureForm,
  type FieldErrors,
} from '@/lib/tour-editor';
import { cardClass, inputClass, secondaryButtonClass, sectionTitleClass } from './styles';

type DeparturesSectionProps = {
  tourId: string;
  departures: AdminDeparture[];
  onChange: (departures: AdminDeparture[]) => void;
};

/** `null` = the "add" row, otherwise the id of the departure being edited. */
type Editing = { id: string | null } | null;

const FORM_ID = 'departure-form';
const headerClass = 'px-3 py-2.5 font-medium';
const cellInput = `${inputClass} py-1.5`;

function describe(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}

export default function DeparturesSection({ tourId, departures, onChange }: DeparturesSectionProps) {
  const [editing, setEditing] = useState<Editing>(null);
  const [form, setForm] = useState<DepartureForm>(departureToForm());
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminDeparture | null>(null);
  const [deleting, setDeleting] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  function startEdit(next: Editing, departure?: AdminDeparture) {
    setEditing(next);
    setForm(departureToForm(departure));
    setFieldErrors({});
    setFormError(null);
  }

  function cancel() {
    if (!busy) setEditing(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!editing || busy) return;

    const parsed = parseDepartureForm(form);
    if (parsed.errors) {
      setFieldErrors(parsed.errors);
      setFormError('Check the highlighted fields.');
      return;
    }

    setBusy(true);
    setFieldErrors({});
    setFormError(null);
    try {
      if (editing.id === null) {
        const created = await createDeparture(tourId, parsed.input);
        onChange(sortDepartures([...departures, created]));
        toast.success('Departure added');
      } else {
        const updated = await updateDeparture(editing.id, parsed.input);
        onChange(sortDepartures(departures.map((item) => (item.id === updated.id ? updated : item))));
        toast.success('Departure updated');
      }
      setEditing(null);
    } catch (error) {
      setFormError(describe(error));
      if (error instanceof ApiError && error.fields) setFieldErrors(error.fields);
      toast.error(describe(error));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await deleteDeparture(target.id);
      onChange(departures.filter((item) => item.id !== target.id));
      setDeleteTarget(null);
      toast.success('Departure deleted');
    } catch (error) {
      setDeleteTarget(null);
      toast.error(describe(error));
    } finally {
      setDeleting(false);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      cancel();
    }
  }

  const fieldProps = (name: keyof DepartureForm, errorKey: string, label: string) => ({
    form: FORM_ID,
    'aria-label': label,
    'aria-invalid': fieldErrors[errorKey] ? (true as const) : undefined,
    title: fieldErrors[errorKey],
    value: form[name],
    onKeyDown,
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [name]: event.target.value })),
  });

  const renderEditRow = (key: string) => (
    <tr key={key} className="border-t border-line bg-blue/5 align-top">
      <td className="px-3 py-2">
        <input type="date" required autoFocus className={cellInput} {...fieldProps('startDate', 'startDate', 'Start date')} />
      </td>
      <td className="px-3 py-2">
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={1000}
          step={1}
          required
          className={`${cellInput} w-24`}
          {...fieldProps('capacity', 'capacity', 'Capacity')}
        />
      </td>
      <td className="px-3 py-2 text-muted">{editing?.id ? departures.find((d) => d.id === editing.id)?.seatsLeft : '—'}</td>
      <td className="px-3 py-2">
        <input
          type="text"
          inputMode="decimal"
          required
          placeholder="2350"
          className={`${cellInput} w-28`}
          {...fieldProps('price', 'priceCents', 'Price in USD')}
        />
      </td>
      <td className="px-3 py-2">
        <div className="flex min-w-56 flex-col gap-1.5">
          <input type="text" maxLength={500} placeholder="Note (EN)" className={cellInput} {...fieldProps('noteEn', 'noteEn', 'Note in English')} />
          <input type="text" maxLength={500} lang="mn" placeholder="Note (MN)" className={cellInput} {...fieldProps('noteMn', 'noteMn', 'Note in Mongolian')} />
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="flex justify-end gap-2">
          <button
            type="submit"
            form={FORM_ID}
            disabled={busy}
            className="rounded-md bg-blue px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" onClick={cancel} disabled={busy} className={secondaryButtonClass}>
            Cancel
          </button>
        </div>
      </td>
    </tr>
  );

  return (
    <section id="section-departures" tabIndex={-1} aria-labelledby="departures-title" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="departures-title" className={sectionTitleClass}>
            Available dates
          </h2>
          <p className="mt-1 text-xs text-muted">Dates are saved as soon as you save the row, separately from “Save changes”.</p>
        </div>
        <button
          type="button"
          onClick={() => startEdit({ id: null })}
          disabled={editing !== null}
          className={secondaryButtonClass}
        >
          <Plus size={16} aria-hidden="true" /> Add departure
        </button>
      </div>

      <form id={FORM_ID} onSubmit={(event) => void submit(event)} noValidate />

      {formError && (
        <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {formError}
          {Object.entries(fieldErrors).map(([key, message]) => (
            <span key={key} className="block text-xs">
              {message}
            </span>
          ))}
        </p>
      )}

      {departures.length === 0 && editing === null ? (
        <p className="mt-4 rounded-lg border border-dashed border-line p-4 text-sm text-muted">
          No dates yet. Add a departure so guests can book.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-3xl text-left text-sm">
            <thead className="bg-paper text-muted">
              <tr>
                <th scope="col" className={headerClass}>Start</th>
                <th scope="col" className={headerClass}>Capacity</th>
                <th scope="col" className={headerClass}>Seats left</th>
                <th scope="col" className={headerClass}>Price</th>
                <th scope="col" className={headerClass}>Note</th>
                <th scope="col" className={`${headerClass} text-right`}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {departures.map((departure) =>
                editing?.id === departure.id ? (
                  renderEditRow(departure.id)
                ) : (
                  <tr key={departure.id} className="border-t border-line">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {formatDate(departure.startDate)}
                      {departure.startDate < today && (
                        <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-700">Past</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{departure.capacity}</td>
                    <td className="px-3 py-2.5">{departure.seatsLeft}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{formatUsd(departure.priceCents)}</td>
                    <td className="px-3 py-2.5 text-muted">{departure.noteEn || departure.noteMn || '—'}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          disabled={editing !== null}
                          onClick={() => startEdit({ id: departure.id }, departure)}
                          aria-label={`Edit departure ${formatDate(departure.startDate)}`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-paper disabled:opacity-50"
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={editing !== null}
                          onClick={() => setDeleteTarget(departure)}
                          aria-label={`Delete departure ${formatDate(departure.startDate)}`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 size={14} aria-hidden="true" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ),
              )}
              {editing?.id === null && renderEditRow('new')}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this departure?"
        description={
          deleteTarget
            ? `The ${formatDate(deleteTarget.startDate)} departure will be removed. Departures with open or confirmed bookings can't be deleted.`
            : ''
        }
        confirmLabel="Delete departure"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  );
}

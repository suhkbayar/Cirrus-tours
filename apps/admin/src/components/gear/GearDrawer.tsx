import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '@/components/ConfirmDialog';
import { ApiError } from '@/lib/api';
import { inputClass, labelClass } from '@/components/tour-editor/styles';
import GearPhotoField from './GearPhotoField';
import MultiSelect from './MultiSelect';
import Switch from './Switch';
import { createGear, gearErrorMessage, isStale, updateGear } from './gear-api';
import {
  INTEREST_OPTIONS,
  REGION_OPTIONS,
  SEASON_OPTIONS,
  draftToCreate,
  draftToUpdate,
  emptyDraft,
  idError,
  isDirty,
  suggestId,
  toDraft,
  validateDraft,
  type AdminGearItem,
  type FieldErrors,
  type GearDraft,
} from './gear-model';

type GearDrawerProps = {
  /** The saved item being edited, or null to create a new one. */
  item: AdminGearItem | null;
  onClose: () => void;
  /** An item was created or saved; the page puts it in the list. */
  onSaved: (item: AdminGearItem, created: boolean) => void;
  /** Re-fetches the list and reopens this drawer on the fresh copy (after a stale save). */
  onReload: () => Promise<void>;
  onToggleActive: (item: AdminGearItem, active: boolean) => Promise<void>;
};

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

/** The editor for one gear item (or a new one): a slide-over panel with the whole form. */
export default function GearDrawer({ item, onClose, onSaved, onReload, onToggleActive }: GearDrawerProps) {
  const creating = item === null;
  const [draft, setDraft] = useState<GearDraft>(() => (item ? toDraft(item) : emptyDraft()));
  const [idTouched, setIdTouched] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const firstField = useRef<HTMLInputElement>(null);

  const dirty = isDirty(draft, item);
  const heading = creating ? 'New gear item' : item.nameEn;

  useEffect(() => firstField.current?.focus(), []);

  function requestClose() {
    if (saving) return;
    if (dirty) setDiscardOpen(true);
    else onClose();
  }

  // Esc closes the panel, unless the discard question is open (it handles Esc itself).
  const latestRequestClose = useRef(requestClose);
  latestRequestClose.current = requestClose;
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !discardOpen) latestRequestClose.current();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [discardOpen]);

  function patch(changes: Partial<GearDraft>) {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function setName(nameEn: string) {
    // The id follows the name until the editor types one themselves.
    patch(creating && !idTouched ? { nameEn, id: suggestId(nameEn) } : { nameEn });
  }

  function clearError(...keys: string[]) {
    setErrors((current) => {
      if (!keys.some((key) => key in current)) return current;
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;

    const problems = validateDraft(draft, { creating });
    setErrors(problems);
    setFormError(null);
    if (Object.keys(problems).length > 0) {
      setFormError('Fix the highlighted fields and try again.');
      return;
    }

    setSaving(true);
    try {
      if (item) {
        const saved = await updateGear(item.id, draftToUpdate(draft, item.updatedAt));
        setDraft(toDraft(saved));
        onSaved(saved, false);
        toast.success('Item saved');
      } else {
        const created = await createGear(draftToCreate(draft));
        onSaved(created, true);
        toast.success('Item created. Upload a photo, then switch it on.');
      }
    } catch (error) {
      if (isStale(error)) {
        setStale(true);
      } else {
        if (error instanceof ApiError && error.fields) setErrors(error.fields);
        setFormError(gearErrorMessage(error));
      }
    } finally {
      setSaving(false);
    }
  }

  async function reload() {
    setReloading(true);
    try {
      await onReload();
    } catch (error) {
      toast.error(gearErrorMessage(error));
    } finally {
      setReloading(false);
    }
  }

  async function toggleActive(active: boolean) {
    if (!item || toggling) return;
    setToggling(true);
    try {
      await onToggleActive(item, active);
    } finally {
      setToggling(false);
    }
  }

  const idValue = draft.id.trim();
  const liveIdError = creating && idTouched && idValue ? idError(idValue) : null;
  const noPhoto = !item || item.photoUrl === '';

  return (
    <div
      className="fixed inset-0 z-30 flex justify-end bg-navy/40"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="gear-drawer-title"
        onSubmit={(event) => void submit(event)}
        noValidate
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 id="gear-drawer-title" className="truncate text-lg font-semibold tracking-tight">
              {heading}
            </h2>
            {item && <p className="text-xs text-muted">{item.id}</p>}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-paper hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {stale && (
            <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <p>This item was changed by someone else, so your save was not applied. Reload to see their changes.</p>
              <button
                type="button"
                disabled={reloading}
                onClick={() => void reload()}
                className="mt-2 rounded-md bg-amber-900 px-3 py-1 text-xs font-medium text-white disabled:opacity-60"
              >
                {reloading ? 'Reloading…' : 'Reload item'}
              </button>
            </div>
          )}
          {formError && !stale && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
              {formError}
            </p>
          )}

          {creating ? (
            <Field
              id="gear-id"
              label="Id"
              error={errors.id ?? liveIdError ?? undefined}
              hint="Lower case letters, digits and hyphens. It cannot be changed later: carts and orders store it."
            >
              <input
                id="gear-id"
                value={draft.id}
                maxLength={40}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={errors.id || liveIdError ? true : undefined}
                aria-describedby={errors.id || liveIdError ? 'gear-id-error' : undefined}
                onChange={(event) => {
                  setIdTouched(true);
                  patch({ id: event.target.value.toLowerCase() });
                  clearError('id');
                }}
                className={`${inputClass} mt-1 font-mono`}
              />
            </Field>
          ) : (
            <div>
              <p className={labelClass}>Id</p>
              <p className="mt-1 font-mono text-sm">{draft.id}</p>
              <p className="mt-1 text-xs text-muted">The id is permanent: carts and orders store it.</p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="gear-name-en" label="Name (EN)" error={errors.nameEn}>
              <input
                id="gear-name-en"
                ref={firstField}
                value={draft.nameEn}
                maxLength={120}
                aria-invalid={errors.nameEn ? true : undefined}
                aria-describedby={errors.nameEn ? 'gear-name-en-error' : undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  clearError('nameEn');
                }}
                className={`${inputClass} mt-1`}
              />
            </Field>
            <Field id="gear-name-mn" label="Name (MN), optional" error={errors.nameMn}>
              <input
                id="gear-name-mn"
                value={draft.nameMn}
                maxLength={120}
                onChange={(event) => patch({ nameMn: event.target.value })}
                className={`${inputClass} mt-1`}
              />
            </Field>
          </div>

          <Field id="gear-why-en" label="Why bring it (EN)" error={errors.whyEn}>
            <textarea
              id="gear-why-en"
              value={draft.whyEn}
              rows={3}
              maxLength={500}
              aria-invalid={errors.whyEn ? true : undefined}
              aria-describedby={errors.whyEn ? 'gear-why-en-error' : undefined}
              onChange={(event) => {
                patch({ whyEn: event.target.value });
                clearError('whyEn');
              }}
              className={`${inputClass} mt-1`}
            />
          </Field>
          <Field id="gear-why-mn" label="Why bring it (MN), optional" error={errors.whyMn}>
            <textarea
              id="gear-why-mn"
              value={draft.whyMn}
              rows={3}
              maxLength={500}
              onChange={(event) => patch({ whyMn: event.target.value })}
              className={`${inputClass} mt-1`}
            />
          </Field>

          <Field
            id="gear-price"
            label="Price (US dollars)"
            error={errors.priceCents ?? errors.price}
            hint="Carts that already hold this item are asked to confirm the new price at checkout."
          >
            <div className="relative mt-1 max-w-40">
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted">
                $
              </span>
              <input
                id="gear-price"
                inputMode="decimal"
                value={draft.price}
                maxLength={12}
                aria-invalid={errors.priceCents || errors.price ? true : undefined}
                aria-describedby={errors.priceCents || errors.price ? 'gear-price-error' : undefined}
                onChange={(event) => {
                  patch({ price: event.target.value });
                  clearError('priceCents', 'price');
                }}
                className={`${inputClass} pl-7 tabular-nums`}
              />
            </div>
          </Field>

          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <div className="flex items-center gap-3">
              <Switch checked={draft.merch} label="Merch" onChange={(merch) => patch({ merch })} />
              <span className="text-sm">
                Merch <span className="text-xs text-muted">(Cirrus-branded)</span>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={draft.essential} label="Essential" onChange={(essential) => patch({ essential })} />
              <span className="text-sm">
                Essential <span className="text-xs text-muted">(suggested for every trip)</span>
              </span>
            </div>
          </div>

          <MultiSelect
            legend="Regions"
            hint="Suggest it for these regions. None selected means any region."
            options={REGION_OPTIONS}
            value={draft.regions}
            onChange={(regions) => patch({ regions })}
          />
          <MultiSelect
            legend="Seasons"
            hint="None selected means any season."
            options={SEASON_OPTIONS}
            value={draft.seasons}
            onChange={(seasons) => patch({ seasons })}
          />
          <MultiSelect
            legend="Interests"
            hint="Used by the trip planner. None selected means untagged."
            options={INTEREST_OPTIONS}
            value={draft.interests}
            onChange={(interests) => patch({ interests })}
          />

          <GearPhotoField
            item={item}
            disabled={saving}
            onSaved={(saved) => {
              patch({ photoUrl: saved.photoUrl });
              onSaved(saved, false);
              toast.success('Photo saved');
            }}
            onStale={() => setStale(true)}
          />

          {item && (
            <div className="flex items-center gap-3 rounded-lg border border-line bg-paper/60 px-4 py-3">
              <Switch
                checked={item.active}
                label={`Active: ${item.nameEn}`}
                disabled={toggling || (noPhoto && !item.active)}
                onChange={(active) => void toggleActive(active)}
              />
              <div className="text-sm">
                <p className="font-medium">{item.active ? 'Active' : 'Inactive'}</p>
                <p className="text-xs text-muted">
                  {item.active
                    ? 'Shown on the marketplace. Switch off to hide it; carts drop it and checkout refuses it.'
                    : noPhoto
                      ? 'Hidden from the marketplace. Upload a photo before switching it on.'
                      : 'Hidden from the marketplace.'}
                </p>
              </div>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-3 border-t border-line px-6 py-4">
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-60"
          >
            {dirty ? 'Cancel' : 'Close'}
          </button>
          <button
            type="submit"
            disabled={saving || stale || (!creating && !dirty)}
            className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : creating ? 'Create item' : 'Save changes'}
          </button>
        </footer>
      </form>

      <ConfirmDialog
        open={discardOpen}
        title="Discard your changes?"
        description="You have unsaved changes to this item. They will be lost."
        confirmLabel="Discard changes"
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => {
          setDiscardOpen(false);
          onClose();
        }}
      />
    </div>
  );
}

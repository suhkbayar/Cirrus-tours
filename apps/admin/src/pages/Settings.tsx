import { useEffect, useState, type FormEvent } from 'react';
import type { SettingKey, SiteSettings } from '@cirrus/db/types';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useUser } from '@/lib/auth-context';
import { buildPatch, fieldErrors, toForm, type SettingsForm } from '@/lib/settings-form';

type FieldConfig = {
  key: SettingKey;
  label: string;
  hint: string;
  type?: 'email' | 'url' | 'tel';
  rows?: number;
  placeholder?: string;
};

const fields: FieldConfig[] = [
  {
    key: 'inquiryEmail',
    label: 'Inquiry email',
    hint: 'Where the “Open email draft” button on the trip planner sends trip briefs. Public.',
    type: 'email',
    placeholder: 'hello@example.com',
  },
  {
    key: 'whatsappNumber',
    label: 'WhatsApp number',
    hint: 'International format, digits only, for example 97699112233. Public: used for the chat button.',
    type: 'tel',
    placeholder: '97699112233',
  },
  {
    key: 'messengerPage',
    label: 'Messenger page',
    hint: 'The Facebook page username, for example cirrus.tours. Public: used for the chat button.',
    placeholder: 'cirrus.tours',
  },
  {
    key: 'notifyEmails',
    label: 'Order notification emails',
    hint: 'Who is emailed about new orders and inquiries. One address per line, up to 5. Private.',
    rows: 3,
    placeholder: 'ops@example.com',
  },
  {
    key: 'bankTransferDetails',
    label: 'Bank transfer details',
    hint: 'Shown to customers who choose to pay by bank transfer. Up to 1000 characters. Private.',
    rows: 5,
  },
  {
    key: 'adminUrl',
    label: 'Admin address',
    hint: 'The full web address of this admin, used in links inside emails. Private.',
    type: 'url',
    placeholder: 'https://admin.example.com',
  },
  {
    key: 'siteUrl',
    label: 'Site address',
    hint: 'The full web address of the public site, used in links inside emails. Private.',
    type: 'url',
    placeholder: 'https://www.example.com',
  },
];

const control =
  'mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20 disabled:bg-paper disabled:text-muted';

export default function Settings() {
  const user = useUser();
  const isOwner = user.role === 'owner';
  const [initial, setInitial] = useState<SettingsForm | null>(null);
  const [form, setForm] = useState<SettingsForm | null>(null);
  const [errors, setErrors] = useState<Partial<Record<SettingKey, string>>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<SiteSettings>('/api/admin/settings')
      .then((settings) => {
        if (cancelled) return;
        const loaded = toForm(settings);
        setInitial(loaded);
        setForm(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof ApiError ? error.message : 'Could not load the settings.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!initial || !form || !isOwner) return;

    const patch = buildPatch(initial, form);
    if (Object.keys(patch).length === 0) {
      toast.info('Nothing to save: no setting was changed.');
      return;
    }

    setSaving(true);
    setErrors({});
    try {
      const saved = toForm(await api<SiteSettings>('/api/admin/settings', { method: 'PUT', body: patch }));
      setInitial(saved);
      setForm(saved);
      toast.success('Settings saved.');
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        toast.error('Only owners can change settings.');
      } else if (error instanceof ApiError && error.status === 422) {
        const byField = fieldErrors(error.fields);
        setErrors(byField);
        toast.error(Object.keys(byField).length > 0 ? 'Check the highlighted fields.' : error.message);
      } else {
        toast.error(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-2 text-muted">
        Contact details and payment instructions. Changes reach the public site within about five minutes.
      </p>
      {isOwner ? (
        <p className="mt-1 text-sm text-muted">
          To add people or change roles, open <Link to="/staff" className="text-blue underline">Staff</Link>.
        </p>
      ) : (
        <p className="mt-3 max-w-2xl rounded-md border border-line bg-paper px-3 py-2 text-sm" role="note">
          Only owners can change settings. You can read them here.
        </p>
      )}

      {loadError ? (
        <p className="mt-6 text-sm text-red-800" role="alert">
          {loadError}
        </p>
      ) : !form ? (
        <p className="mt-6 text-sm text-muted">Loading…</p>
      ) : (
        <form onSubmit={handleSave} className="mt-6 max-w-2xl space-y-5 rounded-lg border border-line bg-white p-6" noValidate>
          {fields.map(({ key, label, hint, type, rows, placeholder }) => {
            const id = `setting-${key}`;
            const error = errors[key];
            const common = {
              id,
              value: form[key],
              disabled: !isOwner || saving,
              placeholder,
              className: control,
              'aria-invalid': error ? true : undefined,
              'aria-describedby': `${id}-hint${error ? ` ${id}-error` : ''}`,
            };
            const onChange = (value: string) => setForm({ ...form, [key]: value });
            return (
              <div key={key}>
                <label htmlFor={id} className="text-sm font-medium">
                  {label}
                </label>
                {rows ? (
                  <textarea {...common} rows={rows} onChange={(e) => onChange(e.target.value)} />
                ) : (
                  <input {...common} type={type ?? 'text'} onChange={(e) => onChange(e.target.value)} />
                )}
                <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
                  {hint}
                </p>
                {error && (
                  <p id={`${id}-error`} className="mt-1 text-xs font-medium text-red-800" role="alert">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
          <button
            type="submit"
            disabled={!isOwner || saving}
            className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save settings'}
          </button>
        </form>
      )}
    </section>
  );
}

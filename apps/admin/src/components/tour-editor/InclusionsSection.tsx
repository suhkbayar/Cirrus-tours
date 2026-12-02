import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import {
  addInclusion,
  fieldDomId,
  fieldError,
  type FieldErrors,
  type InclusionDraft,
  type Lang,
} from '@/lib/tour-editor';
import { LangTabs } from './LangField';
import { cardClass, iconButtonClass, inputClass, secondaryButtonClass, sectionTitleClass } from './styles';
import { useErrorLang } from './useErrorLang';

type InclusionsSectionProps = {
  items: InclusionDraft[];
  errors: FieldErrors;
  onChange: (items: InclusionDraft[]) => void;
};

const kinds = [
  { kind: 'included', title: 'Included', addLabel: 'the included list', icon: Check, iconClass: 'text-emerald-600' },
  { kind: 'excluded', title: 'Not included', addLabel: 'the not included list', icon: X, iconClass: 'text-red-600' },
] as const;

export default function InclusionsSection({ items, errors, onChange }: InclusionsSectionProps) {
  const errorCount = (lang: Lang) =>
    Object.keys(errors).filter((path) => path.startsWith('inclusions.') && path.endsWith(lang === 'en' ? 'En' : 'Mn'));
  const [lang, setLang] = useErrorLang(
    'en',
    errorCount('en').length > 0 ? 'error' : undefined,
    errorCount('mn').length > 0 ? 'error' : undefined,
  );
  const [lastAdded, setLastAdded] = useState<string | null>(null);

  const mnMissing = items.some((item) => item.textMn.trim() === '');

  function update(key: string, patch: Partial<InclusionDraft>) {
    onChange(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function add(kind: InclusionDraft['kind']) {
    const next = addInclusion(items, kind);
    setLastAdded(next[next.length - 1].key);
    onChange(next);
  }

  return (
    <section id="section-inclusions" tabIndex={-1} aria-labelledby="inclusions-title" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="inclusions-title" className={sectionTitleClass}>
          Inclusions
        </h2>
        <LangTabs
          lang={lang}
          onChange={setLang}
          label="Inclusions language"
          filled={{
            en: items.some((item) => item.textEn.trim() !== ''),
            mn: items.some((item) => item.textMn.trim() !== ''),
          }}
        />
      </div>
      {lang === 'mn' && mnMissing && (
        <p className="mt-2 text-xs text-amber-800">Items without Mongolian text show in English on the MN site.</p>
      )}

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        {kinds.map(({ kind, title, addLabel, icon: Icon, iconClass }) => {
          const rows = items.map((item, index) => ({ item, index })).filter(({ item }) => item.kind === kind);
          return (
            <div key={kind}>
              <h3 className="text-sm font-medium">{title}</h3>
              <ul className="mt-2 space-y-2">
                {rows.map(({ item, index }) => {
                  const path = `inclusions.${index}.text${lang === 'en' ? 'En' : 'Mn'}`;
                  const error = fieldError(errors, path);
                  const id = fieldDomId(path);
                  return (
                    <li key={item.key}>
                      <div className="flex items-center gap-2">
                        <Icon size={16} aria-hidden="true" className={`shrink-0 ${iconClass}`} />
                        <input
                          id={id}
                          type="text"
                          lang={lang}
                          autoFocus={item.key === lastAdded}
                          value={lang === 'en' ? item.textEn : item.textMn}
                          maxLength={300}
                          placeholder={lang === 'en' ? 'e.g. Airport transfers' : 'Mongolian text (optional)'}
                          aria-label={`${title} item ${rows.findIndex((row) => row.index === index) + 1}, ${lang === 'en' ? 'English' : 'Mongolian'}`}
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? `${id}-error` : undefined}
                          onChange={(event) => update(item.key, lang === 'en' ? { textEn: event.target.value } : { textMn: event.target.value })}
                          className={inputClass}
                        />
                        <button
                          type="button"
                          onClick={() => onChange(items.filter((other) => other.key !== item.key))}
                          aria-label={`Remove ${title.toLowerCase()} item ${rows.findIndex((row) => row.index === index) + 1}`}
                          className={iconButtonClass}
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      </div>
                      {error && (
                        <p id={`${id}-error`} role="alert" className="mt-1 ml-6 text-xs text-red-700">
                          {error}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <button type="button" onClick={() => add(kind)} className={`${secondaryButtonClass} mt-3`}>
                <Plus size={16} aria-hidden="true" /> Add item
                <span className="sr-only"> to {addLabel}</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

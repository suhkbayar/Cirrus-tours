import { fieldDomId, fieldWrapId, MN_MISSING_HINT, type Lang } from '@/lib/tour-editor';
import { inputClass, labelClass } from './styles';
import { useErrorLang } from './useErrorLang';

type LangTabsProps = {
  lang: Lang;
  onChange: (lang: Lang) => void;
  /** Which languages have text. A dot marks them. */
  filled: Record<Lang, boolean>;
  label?: string;
};

/** The EN / MN switch. A dot marks a language that has text. */
export function LangTabs({ lang, onChange, filled, label = 'Language' }: LangTabsProps) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border border-line bg-paper p-0.5">
      {(['en', 'mn'] as const).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={lang === value}
          onClick={() => onChange(value)}
          className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold uppercase ${
            lang === value ? 'bg-white text-blue shadow-sm' : 'text-muted hover:text-ink'
          }`}
        >
          {value}
          <span
            aria-hidden="true"
            className={`size-1.5 rounded-full ${filled[value] ? 'bg-emerald-500' : 'bg-line'}`}
          />
          <span className="sr-only">{filled[value] ? 'has text' : 'empty'}</span>
        </button>
      ))}
    </div>
  );
}

type LangFieldProps = {
  label: string;
  /** Dotted path without the language suffix, e.g. "name" or "itinerary.2.title". */
  idBase: string;
  valueEn: string;
  valueMn: string;
  onChange: (lang: Lang, value: string) => void;
  errorEn?: string;
  errorMn?: string;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  /** Controlled language: the field then shows no tabs of its own (the parent does). */
  lang?: Lang;
  /** Show "Mongolian version missing" under an empty MN field. Default true. */
  showMissingHint?: boolean;
};

/** One text field with an EN / MN switch, the "Mongolian missing" hint and an inline error. */
export default function LangField({
  label,
  idBase,
  valueEn,
  valueMn,
  onChange,
  errorEn,
  errorMn,
  multiline = false,
  rows = 4,
  maxLength,
  placeholder,
  lang: controlledLang,
  showMissingHint = true,
}: LangFieldProps) {
  const [ownLang, setOwnLang] = useErrorLang('en', errorEn, errorMn);
  const lang = controlledLang ?? ownLang;
  const isMn = lang === 'mn';
  const value = isMn ? valueMn : valueEn;
  const error = isMn ? errorMn : errorEn;
  const path = `${idBase}${isMn ? 'Mn' : 'En'}`;
  const id = fieldDomId(path);
  const missing = showMissingHint && isMn && value.trim() === '';

  const shared = {
    id,
    name: path,
    value,
    maxLength,
    lang: isMn ? 'mn' : 'en',
    placeholder: isMn ? undefined : placeholder,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : missing ? `${id}-hint` : undefined,
    className: inputClass,
  } as const;

  return (
    <div id={fieldWrapId(path)}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className={labelClass}>
          {label}
          {controlledLang !== undefined && <span className="ml-1.5 text-xs font-normal text-muted uppercase">{lang}</span>}
        </label>
        {controlledLang === undefined && (
          <LangTabs
            lang={lang}
            onChange={setOwnLang}
            filled={{ en: valueEn.trim() !== '', mn: valueMn.trim() !== '' }}
            label={`${label} language`}
          />
        )}
      </div>
      {multiline ? (
        <textarea {...shared} rows={rows} onChange={(event) => onChange(lang, event.target.value)} />
      ) : (
        <input {...shared} type="text" onChange={(event) => onChange(lang, event.target.value)} />
      )}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      ) : (
        missing && (
          <p id={`${id}-hint`} className="mt-1 text-xs text-amber-800">
            {MN_MISSING_HINT}
          </p>
        )
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { MEALS } from '@cirrus/db/types';
import { ChevronDown, ChevronUp, GripVertical, Trash2 } from 'lucide-react';
import {
  fieldDomId,
  fieldError,
  type AdminTourPhoto,
  type DayDraft,
  type FieldErrors,
  type Lang,
} from '@/lib/tour-editor';
import LangField, { LangTabs } from './LangField';
import { iconButtonClass, inputClass, labelClass } from './styles';
import { useErrorLang } from './useErrorLang';

type DayCardProps = {
  day: DayDraft;
  index: number;
  count: number;
  photos: AdminTourPhoto[];
  errors: FieldErrors;
  onChange: (patch: Partial<DayDraft>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
};

const mealLabels = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' } as const;

const TEXT_KEYS = ['daysLabel', 'title', 'description', 'place', 'overnight', 'drive'] as const;
type TextKey = (typeof TEXT_KEYS)[number];

const isFilled = (value: string) => value.trim() !== '';

export default function DayCard({ day, index, count, photos, errors, onChange, onMove, onRemove }: DayCardProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: day.key,
  });
  const [open, setOpen] = useState(true);

  const prefix = `itinerary.${index}`;
  const errorFor = (key: TextKey, lang: Lang) => fieldError(errors, `${prefix}.${key}${lang === 'en' ? 'En' : 'Mn'}`);
  const hasEnError = TEXT_KEYS.some((key) => errorFor(key, 'en'));
  const hasMnError = TEXT_KEYS.some((key) => errorFor(key, 'mn'));
  const [lang, setLang] = useErrorLang('en', hasEnError ? 'error' : undefined, hasMnError ? 'error' : undefined);

  const panoramaId = fieldDomId(`${prefix}.panoramaUrl`);
  const panoramaError = fieldError(errors, `${prefix}.panoramaUrl`);
  const hasError = hasEnError || hasMnError || Boolean(panoramaError);
  // A field with an error must be visible, so a collapsed card opens.
  useEffect(() => {
    if (hasError) setOpen(true);
  }, [hasError]);
  const panelId = `day-panel-${day.key}`;
  const title = day.titleEn.trim() || day.titleMn.trim();

  const text = (key: TextKey, label: string, options: { multiline?: boolean; rows?: number; max: number }) => (
    <LangField
      label={label}
      idBase={`${prefix}.${key}`}
      lang={lang}
      valueEn={day[`${key}En`]}
      valueMn={day[`${key}Mn`]}
      errorEn={errorFor(key, 'en')}
      errorMn={errorFor(key, 'mn')}
      multiline={options.multiline}
      rows={options.rows}
      maxLength={options.max}
      showMissingHint={key === 'title' || key === 'description'}
      onChange={(changed, value) => onChange({ [`${key}${changed === 'en' ? 'En' : 'Mn'}`]: value } as Partial<DayDraft>)}
    />
  );

  function toggleMeal(meal: (typeof MEALS)[number]) {
    // Always in breakfast, lunch, dinner order.
    onChange({ meals: MEALS.filter((m) => (m === meal ? !day.meals.includes(m) : day.meals.includes(m))) });
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`rounded-lg border bg-white ${hasError ? 'border-red-400' : 'border-line'} ${
        isDragging ? 'relative z-10 shadow-xl' : ''
      }`}
    >
      <div className="flex items-center gap-1 p-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag day ${index + 1} to reorder. Press space, then the arrow keys.`}
          className={`${iconButtonClass} cursor-grab touch-none active:cursor-grabbing`}
        >
          <GripVertical size={18} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-paper"
        >
          <span className="shrink-0 rounded bg-paper px-2 py-0.5 text-xs font-semibold text-navy">
            {day.daysLabelEn.trim() || `Day ${index + 1}`}
          </span>
          <span className={`truncate text-sm font-medium ${title ? '' : 'text-muted'}`}>{title || 'Untitled day'}</span>
        </button>

        <button
          type="button"
          onClick={() => onMove(index - 1)}
          disabled={index === 0}
          aria-label={`Move day ${index + 1} up`}
          className={iconButtonClass}
        >
          <ChevronUp size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onMove(index + 1)}
          disabled={index === count - 1}
          aria-label={`Move day ${index + 1} down`}
          className={iconButtonClass}
        >
          <ChevronDown size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove day ${index + 1}`}
          className={`${iconButtonClass} hover:text-red-700`}
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>

      <div id={panelId} hidden={!open} className="space-y-4 border-t border-line p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted">Editing the {lang === 'en' ? 'English' : 'Mongolian'} text of this day.</p>
          <LangTabs
            lang={lang}
            onChange={setLang}
            label={`Day ${index + 1} language`}
            filled={{
              en: isFilled(day.titleEn) || isFilled(day.descriptionEn),
              mn: isFilled(day.titleMn) || isFilled(day.descriptionMn),
            }}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {text('daysLabel', 'Days label', { max: 100 })}
          {text('title', 'Title', { max: 200 })}
        </div>
        {text('description', 'Description', { multiline: true, rows: 4, max: 5000 })}
        <div className="grid gap-4 sm:grid-cols-3">
          {text('place', 'Place', { max: 200 })}
          {text('overnight', 'Overnight', { max: 200 })}
          {text('drive', 'Distance / drive time', { max: 200 })}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <legend className={labelClass}>Meals included</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {MEALS.map((meal) => (
                <label
                  key={meal}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm has-[:checked]:border-blue has-[:checked]:bg-blue/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue/30"
                >
                  <input
                    type="checkbox"
                    checked={day.meals.includes(meal)}
                    onChange={() => toggleMeal(meal)}
                    className="size-4 accent-blue"
                  />
                  {mealLabels[meal]}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor={fieldDomId(`${prefix}.photoId`)} className={labelClass}>
              Photo
            </label>
            <select
              id={fieldDomId(`${prefix}.photoId`)}
              value={day.photoId ?? ''}
              onChange={(event) => onChange({ photoId: event.target.value || null })}
              className={`${inputClass} mt-1.5`}
            >
              <option value="">No photo</option>
              {photos.map((photo, photoIndex) => (
                <option key={photo.id} value={photo.id}>
                  {`Photo ${photoIndex + 1}${photoIndex === 0 ? ' (cover)' : ''} · ${photo.altEn || 'no alt text'}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor={panoramaId} className={labelClass}>
            360° view (Google Street View)
          </label>
          <input
            id={panoramaId}
            type="text"
            value={day.panoramaUrl}
            onChange={(event) => onChange({ panoramaUrl: event.target.value })}
            placeholder={'<iframe src="https://www.google.com/maps/embed?pb=…'}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={panoramaError ? true : undefined}
            aria-describedby={panoramaError ? `${panoramaId}-hint ${panoramaId}-error` : `${panoramaId}-hint`}
            className={`${inputClass} mt-1.5`}
          />
          {panoramaError && (
            <p id={`${panoramaId}-error`} className="mt-1 text-sm text-red-700">{panoramaError}</p>
          )}
          <p id={`${panoramaId}-hint`} className="mt-1 text-xs text-muted">
            Optional. In Google Maps open Street View at the place, turn to the view you want, then Share → Embed a map → Copy
            HTML, and paste it here. Leave empty for no 360° button.
          </p>
        </div>
      </div>
    </li>
  );
}

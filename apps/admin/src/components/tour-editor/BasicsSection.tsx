import { SEASONS } from '@cirrus/db/types';
import { fieldDomId, fieldError, type FieldErrors, type Lang, type TourDraft } from '@/lib/tour-editor';
import { TOUR_REGIONS } from '@/lib/tours';
import LangField from './LangField';
import { DIFFICULTIES, cardClass, inputClass, labelClass, sectionTitleClass } from './styles';

type BasicsSectionProps = {
  draft: TourDraft;
  errors: FieldErrors;
  /** How many day cards the itinerary has, to flag a Days number that disagrees. */
  itineraryCount: number;
  onChange: (patch: Partial<TourDraft>) => void;
};

type TextKey = 'name' | 'type' | 'timing' | 'introduction';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">
      {message}
    </p>
  );
}

export default function BasicsSection({ draft, errors, itineraryCount, onChange }: BasicsSectionProps) {
  const text = (key: TextKey) => ({
    idBase: key,
    valueEn: draft[`${key}En`],
    valueMn: draft[`${key}Mn`],
    errorEn: fieldError(errors, `${key}En`),
    errorMn: fieldError(errors, `${key}Mn`),
    onChange: (lang: Lang, value: string) =>
      onChange({ [`${key}${lang === 'en' ? 'En' : 'Mn'}`]: value } as Partial<TourDraft>),
  });

  const days = Number(draft.days);
  const daysMismatch = Number.isInteger(days) && days > 0 && days !== itineraryCount && itineraryCount > 0;

  function toggleSeason(id: (typeof SEASONS)[number]['id']) {
    const next = draft.seasons.includes(id) ? draft.seasons.filter((season) => season !== id) : [...draft.seasons, id];
    // Keep the canonical order (spring, summer, autumn, winter) so reselecting does not look like an edit.
    onChange({ seasons: SEASONS.map((season) => season.id).filter((season) => next.includes(season)) });
  }

  return (
    <section id="section-basics" aria-labelledby="basics-title" className={cardClass}>
      <h2 id="basics-title" className={sectionTitleClass}>
        Basics
      </h2>

      <div className="mt-4 space-y-4">
        <LangField label="Tour name" maxLength={200} placeholder="Gobi Desert Odyssey" {...text('name')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <LangField label="Tour type" maxLength={200} placeholder="Small-group adventure" {...text('type')} />
          <LangField label="Timing" maxLength={200} placeholder="May to September" {...text('timing')} />
        </div>
        <LangField label="Introduction" multiline rows={5} maxLength={5000} {...text('introduction')} />
      </div>

      <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor={fieldDomId('region')} className={labelClass}>
            Region
          </label>
          <select
            id={fieldDomId('region')}
            value={draft.region}
            onChange={(event) => onChange({ region: event.target.value as TourDraft['region'] })}
            aria-invalid={fieldError(errors, 'region') ? true : undefined}
            className={`${inputClass} mt-1.5`}
          >
            {TOUR_REGIONS.map((region) => (
              <option key={region.id} value={region.id}>
                {region.name}
              </option>
            ))}
          </select>
          <FieldError id={fieldDomId('region')} message={fieldError(errors, 'region')} />
        </div>

        <div>
          <label htmlFor={fieldDomId('difficulty')} className={labelClass}>
            Difficulty
          </label>
          <select
            id={fieldDomId('difficulty')}
            value={draft.difficulty}
            onChange={(event) => onChange({ difficulty: event.target.value as TourDraft['difficulty'] })}
            aria-invalid={fieldError(errors, 'difficulty') ? true : undefined}
            className={`${inputClass} mt-1.5`}
          >
            <option value="">Not set</option>
            {DIFFICULTIES.map((difficulty) => (
              <option key={difficulty.id} value={difficulty.id}>
                {difficulty.label}
              </option>
            ))}
          </select>
          <FieldError id={fieldDomId('difficulty')} message={fieldError(errors, 'difficulty')} />
        </div>

        <div>
          <label htmlFor={fieldDomId('maxGroup')} className={labelClass}>
            Max group
          </label>
          <input
            id={fieldDomId('maxGroup')}
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            step={1}
            value={draft.maxGroup}
            placeholder="No limit"
            onChange={(event) => onChange({ maxGroup: event.target.value })}
            aria-invalid={fieldError(errors, 'maxGroup') ? true : undefined}
            aria-describedby={fieldError(errors, 'maxGroup') ? `${fieldDomId('maxGroup')}-error` : undefined}
            className={`${inputClass} mt-1.5`}
          />
          <FieldError id={fieldDomId('maxGroup')} message={fieldError(errors, 'maxGroup')} />
        </div>

        <div>
          <label htmlFor={fieldDomId('days')} className={labelClass}>
            Days
          </label>
          <input
            id={fieldDomId('days')}
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            step={1}
            value={draft.days}
            onChange={(event) => onChange({ days: event.target.value })}
            aria-invalid={fieldError(errors, 'days') ? true : undefined}
            aria-describedby={fieldError(errors, 'days') ? `${fieldDomId('days')}-error` : undefined}
            className={`${inputClass} mt-1.5`}
          />
          <FieldError id={fieldDomId('days')} message={fieldError(errors, 'days')} />
          {daysMismatch && (
            <p className="mt-1 text-xs text-amber-800">
              The itinerary below has {itineraryCount} {itineraryCount === 1 ? 'day' : 'days'}.
            </p>
          )}
        </div>
      </div>

      <fieldset className="mt-5" aria-describedby={fieldError(errors, 'seasons') ? `${fieldDomId('seasons')}-error` : undefined}>
        <legend className={labelClass}>Seasons</legend>
        <div id={fieldDomId('seasons')} tabIndex={-1} className="mt-2 flex flex-wrap gap-2">
          {SEASONS.map((season) => (
            <label
              key={season.id}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm has-[:checked]:border-blue has-[:checked]:bg-blue/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue/30"
            >
              <input
                type="checkbox"
                checked={draft.seasons.includes(season.id)}
                onChange={() => toggleSeason(season.id)}
                className="size-4 accent-blue"
              />
              {season.label}
            </label>
          ))}
        </div>
        <FieldError id={fieldDomId('seasons')} message={fieldError(errors, 'seasons')} />
      </fieldset>
    </section>
  );
}

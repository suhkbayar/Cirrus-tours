import { Image, Users } from 'lucide-react';
import {
  draftCompleteness,
  formatUsd,
  previewModel,
  type AdminTour,
  type Lang,
  type TourDraft,
} from '@/lib/tour-editor';
import { TOUR_REGIONS, type TourStatus } from '@/lib/tours';
import { LangTabs } from './LangField';
import { DIFFICULTIES, statusLabels, statusStyles } from './styles';

type PreviewPanelProps = {
  draft: TourDraft;
  tour: Pick<AdminTour, 'photos' | 'departures'>;
  status: TourStatus;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
};

/** A card styled like the website's tour card and detail summary, updated while you type. */
export default function PreviewPanel({ draft, tour, status, lang, onLangChange }: PreviewPanelProps) {
  const model = previewModel(draft, lang, tour);
  const completeness = draftCompleteness(draft);
  const regionName = TOUR_REGIONS.find((region) => region.id === model.region)?.name ?? model.region;
  const difficulty = DIFFICULTIES.find((item) => item.id === model.difficulty)?.label;
  const days = draft.itinerary.length;

  return (
    <aside aria-label="Live preview" className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">Live preview</h2>
        <LangTabs
          lang={lang}
          onChange={onLangChange}
          label="Preview language"
          filled={{ en: completeness.en > 0, mn: completeness.mn > 0 }}
        />
      </div>

      <div className="relative aspect-16/10 bg-paper">
        {model.coverUrl ? (
          <img src={model.coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-muted">
            <Image size={30} aria-hidden="true" />
            <span className="sr-only">No cover photo</span>
          </div>
        )}
        <span className={`absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[status]}`}>
          {statusLabels[status]}
        </span>
      </div>

      <div className="space-y-3 p-4">
        <p className="text-xs font-semibold tracking-wide text-blue uppercase">{regionName}</p>
        <div>
          <h3 className={`text-lg leading-snug font-semibold ${model.title ? '' : 'text-muted'}`}>
            {model.title || 'Untitled tour'}
          </h3>
          {model.subtitle && <p className="mt-1 text-sm text-muted">{model.subtitle}</p>}
        </div>

        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {model.days !== null && (
            <li>
              {model.days} {model.days === 1 ? 'day' : 'days'}
            </li>
          )}
          {difficulty && <li>{difficulty}</li>}
          {model.maxGroup !== null && (
            <li className="inline-flex items-center gap-1">
              <Users size={14} aria-hidden="true" /> Max {model.maxGroup}
            </li>
          )}
        </ul>

        <p className="text-base font-semibold">
          {model.priceCents === null ? (
            <span className="text-sm font-normal text-muted">No price yet</span>
          ) : (
            <>
              <span className="text-sm font-normal text-muted">from </span>
              {formatUsd(model.priceCents)}
            </>
          )}
        </p>

        <div className="border-t border-line pt-3">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Itinerary</p>
          {model.itinerary.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No days yet.</p>
          ) : (
            <ol className="mt-2 space-y-1.5 text-sm">
              {model.itinerary.map((day, index) => (
                <li key={day.key} className="flex gap-2">
                  <span className="w-14 shrink-0 text-muted">{day.label || `Day ${index + 1}`}</span>
                  <span className={day.title ? '' : 'text-muted'}>{day.title || 'Untitled day'}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <div className="border-t border-line bg-paper px-4 py-3 text-xs text-muted">
        <p>
          <span className="font-medium text-ink">
            EN {completeness.en}% · MN {completeness.mn}%
          </span>
          {days > 0 && <> · {days} {days === 1 ? 'day' : 'days'} planned</>}
        </p>
        <p className="mt-1">
          {model.photoCount} {model.photoCount === 1 ? 'photo' : 'photos'}
        </p>
      </div>
    </aside>
  );
}

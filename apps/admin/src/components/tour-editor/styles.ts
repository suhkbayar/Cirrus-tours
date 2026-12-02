import type { TourStatus } from '@/lib/tours';

export const inputClass =
  'block w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20 disabled:bg-paper disabled:opacity-70 aria-[invalid=true]:border-red-600';

export const labelClass = 'text-sm font-medium';

export const cardClass = 'rounded-xl border border-line bg-white p-5';

export const sectionTitleClass = 'text-base font-semibold tracking-tight';

export const secondaryButtonClass =
  'inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-sm font-medium hover:bg-paper disabled:opacity-50';

export const iconButtonClass =
  'inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-paper hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent';

export const statusLabels: Record<TourStatus, string> = {
  published: 'Published',
  draft: 'Draft',
  archived: 'Archived',
};

export const statusStyles: Record<TourStatus, string> = {
  published: 'bg-emerald-100 text-emerald-900',
  draft: 'bg-slate-200 text-slate-700',
  archived: 'bg-amber-100 text-amber-900',
};

export const DIFFICULTIES = [
  { id: 'easy', label: 'Easy' },
  { id: 'moderate', label: 'Moderate' },
  { id: 'challenging', label: 'Challenging' },
] as const;

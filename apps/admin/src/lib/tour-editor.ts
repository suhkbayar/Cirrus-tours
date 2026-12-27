import { panoramaEmbedUrl } from '@cirrus/db/types';
import type { InclusionDTO, Meal, RegionId, SeasonId, TourDifficulty, TourVideoDTO } from '@cirrus/db/types';
import { api } from './api';
import type { TourStatus } from './tours';

/*
 * Tour editor (T42): types, API calls and the pure helpers behind pages/TourEditor.tsx.
 *
 * The server types mirror `AdminTour` & co. from @cirrus/db (see lib/tours.ts for why they are repeated).
 * The editor works on a `TourDraft`: strings everywhere a form input is involved (dollars, days, max group),
 * empty strings for missing Mongolian text, and a stable `key` per day and inclusion for drag and drop.
 */

export type Lang = 'en' | 'mn';
export type { Meal, SeasonId, TourDifficulty, TourVideoDTO };

export type AdminTourPhoto = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  altEn: string;
  altMn: string | null;
  position: number;
};

export type AdminTourDay = {
  id: string;
  position: number;
  daysLabelEn: string;
  daysLabelMn: string | null;
  titleEn: string;
  titleMn: string | null;
  descriptionEn: string;
  descriptionMn: string | null;
  placeEn: string;
  placeMn: string | null;
  overnightEn: string | null;
  overnightMn: string | null;
  driveEn: string | null;
  driveMn: string | null;
  meals: Meal[];
  photoId: string | null;
  panoramaUrl: string | null;
};

export type AdminDeparture = {
  id: string;
  startDate: string;
  capacity: number;
  seatsTaken: number;
  seatsLeft: number;
  priceCents: number;
  noteEn: string | null;
  noteMn: string | null;
};

export type AdminTour = {
  id: string;
  slug: string;
  status: TourStatus;
  region: RegionId;
  days: number;
  seasons: SeasonId[];
  difficulty: TourDifficulty | null;
  maxGroup: number | null;
  nameEn: string;
  nameMn: string | null;
  typeEn: string;
  typeMn: string | null;
  timingEn: string;
  timingMn: string | null;
  introductionEn: string;
  introductionMn: string | null;
  priceFromCents: number | null;
  inclusions: InclusionDTO[];
  /** No longer shown in the editor (the home carousel lists every published tour); kept so saves leave it unchanged. */
  featured: boolean;
  /** The card clip; saved by its own requests (lib/upload-video.ts), like photos. */
  video: TourVideoDTO | null;
  slugLocked: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  completeness: { en: number; mn: number };
  photos: AdminTourPhoto[];
  itinerary: AdminTourDay[];
  departures: AdminDeparture[];
};

export type DepartureInput = {
  startDate: string;
  capacity: number;
  priceCents: number;
  noteEn: string | null;
  noteMn: string | null;
};

/** The body of PUT /api/admin/tours/:id (tourDocumentSchema). */
export type TourPayload = {
  updatedAt: string;
  slug: string;
  region: RegionId;
  days: number;
  seasons: SeasonId[];
  difficulty: TourDifficulty | null;
  maxGroup: number | null;
  nameEn: string;
  nameMn: string | null;
  typeEn: string;
  typeMn: string | null;
  timingEn: string;
  timingMn: string | null;
  introductionEn: string;
  introductionMn: string | null;
  priceFromCents: number | null;
  inclusions: InclusionDTO[];
  featured: boolean;
  itinerary: Array<{
    id?: string;
    daysLabelEn: string;
    daysLabelMn: string | null;
    titleEn: string;
    titleMn: string | null;
    descriptionEn: string;
    descriptionMn: string | null;
    placeEn: string;
    placeMn: string | null;
    overnightEn: string | null;
    overnightMn: string | null;
    driveEn: string | null;
    driveMn: string | null;
    meals: Meal[];
    photoId: string | null;
    panoramaUrl: string | null;
  }>;
};

// ---------------------------------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------------------------------

const tourPath = (id: string) => `/api/admin/tours/${encodeURIComponent(id)}`;

export function getTour(id: string): Promise<AdminTour> {
  return api<AdminTour>(tourPath(id));
}

export function saveTour(id: string, payload: TourPayload): Promise<AdminTour> {
  return api<AdminTour>(tourPath(id), { method: 'PUT', body: payload });
}

export function publishTour(id: string): Promise<AdminTour> {
  return api<AdminTour>(`${tourPath(id)}/publish`, { method: 'POST' });
}

export function unpublishTour(id: string): Promise<AdminTour> {
  return api<AdminTour>(`${tourPath(id)}/unpublish`, { method: 'POST' });
}

export function createDeparture(tourId: string, input: DepartureInput): Promise<AdminDeparture> {
  return api<AdminDeparture>(`${tourPath(tourId)}/departures`, { body: input });
}

export function updateDeparture(id: string, patch: Partial<DepartureInput>): Promise<AdminDeparture> {
  return api<AdminDeparture>(`/api/admin/departures/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
}

export function deleteDeparture(id: string): Promise<void> {
  return api<void>(`/api/admin/departures/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ---------------------------------------------------------------------------------------------------
// Draft model
// ---------------------------------------------------------------------------------------------------

export type DayDraft = {
  /** Stable React / dnd-kit key; the server id for a saved day. */
  key: string;
  /** Missing for a day that was added in this session and not saved yet. */
  id?: string;
  daysLabelEn: string;
  daysLabelMn: string;
  titleEn: string;
  titleMn: string;
  descriptionEn: string;
  descriptionMn: string;
  placeEn: string;
  placeMn: string;
  overnightEn: string;
  overnightMn: string;
  driveEn: string;
  driveMn: string;
  meals: Meal[];
  photoId: string | null;
  /** As pasted: Google's embed code or its address; '' = no 360° view. */
  panoramaUrl: string;
};

export type InclusionDraft = {
  key: string;
  kind: 'included' | 'excluded';
  textEn: string;
  textMn: string;
};

export type TourDraft = {
  slug: string;
  region: RegionId;
  /** Number input value. */
  days: string;
  seasons: SeasonId[];
  difficulty: TourDifficulty | '';
  /** Number input value; '' = no limit. */
  maxGroup: string;
  nameEn: string;
  nameMn: string;
  typeEn: string;
  typeMn: string;
  timingEn: string;
  timingMn: string;
  introductionEn: string;
  introductionMn: string;
  /** Dollars as typed; '' = use the lowest upcoming departure price. */
  price: string;
  inclusions: InclusionDraft[];
  featured: boolean;
  itinerary: DayDraft[];
};

let keyCounter = 0;
export function newKey(): string {
  keyCounter += 1;
  return `new-${keyCounter}`;
}

export function dayToDraft(day: AdminTourDay): DayDraft {
  return {
    key: day.id,
    id: day.id,
    daysLabelEn: day.daysLabelEn,
    daysLabelMn: day.daysLabelMn ?? '',
    titleEn: day.titleEn,
    titleMn: day.titleMn ?? '',
    descriptionEn: day.descriptionEn,
    descriptionMn: day.descriptionMn ?? '',
    placeEn: day.placeEn,
    placeMn: day.placeMn ?? '',
    overnightEn: day.overnightEn ?? '',
    overnightMn: day.overnightMn ?? '',
    driveEn: day.driveEn ?? '',
    driveMn: day.driveMn ?? '',
    meals: [...day.meals],
    photoId: day.photoId,
    panoramaUrl: day.panoramaUrl ?? '',
  };
}

export function emptyDay(position: number): DayDraft {
  return {
    key: newKey(),
    daysLabelEn: `Day ${position + 1}`,
    daysLabelMn: '',
    titleEn: '',
    titleMn: '',
    descriptionEn: '',
    descriptionMn: '',
    placeEn: '',
    placeMn: '',
    overnightEn: '',
    overnightMn: '',
    driveEn: '',
    driveMn: '',
    meals: [],
    photoId: null,
    panoramaUrl: '',
  };
}

export function toDraft(tour: AdminTour): TourDraft {
  return {
    slug: tour.slug,
    region: tour.region,
    days: String(tour.days),
    seasons: [...tour.seasons],
    difficulty: tour.difficulty ?? '',
    maxGroup: tour.maxGroup === null ? '' : String(tour.maxGroup),
    nameEn: tour.nameEn,
    nameMn: tour.nameMn ?? '',
    typeEn: tour.typeEn,
    typeMn: tour.typeMn ?? '',
    timingEn: tour.timingEn,
    timingMn: tour.timingMn ?? '',
    introductionEn: tour.introductionEn,
    introductionMn: tour.introductionMn ?? '',
    price: tour.priceFromCents === null ? '' : centsToDollars(tour.priceFromCents),
    inclusions: tour.inclusions.map((item) => ({
      key: newKey(),
      kind: item.kind,
      textEn: item.textEn,
      textMn: item.textMn ?? '',
    })),
    featured: tour.featured,
    itinerary: tour.itinerary.map(dayToDraft),
  };
}

// ---------------------------------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------------------------------

/** 235000 -> "2350"; 235050 -> "2350.50". */
export function centsToDollars(cents: number): string {
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, '0')}`;
}

/**
 * "2350" or "2,350.5" -> cents. '' -> null (no price). Anything else, a negative amount or a third decimal
 * returns NaN, so a typo can never be saved as another price.
 */
export function dollarsToCents(input: string): number | null {
  const value = input.trim().replace(/,/g, '');
  if (value === '') return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return Number.NaN;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || '0');
}

/** 235000 -> "$2,350"; 235050 -> "$2,350.50". */
export function formatUsd(cents: number): string {
  const fractionDigits = cents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(cents / 100);
}

/** "2027-03-12" -> "12 Mar 2027". */
export function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    parsed,
  );
}

// ---------------------------------------------------------------------------------------------------
// Departure form
// ---------------------------------------------------------------------------------------------------

/** The inline add/edit row of the departures table, as typed. */
export type DepartureForm = {
  startDate: string;
  capacity: string;
  /** Dollars. */
  price: string;
  noteEn: string;
  noteMn: string;
};

export function departureToForm(departure?: AdminDeparture): DepartureForm {
  return departure
    ? {
        startDate: departure.startDate,
        capacity: String(departure.capacity),
        price: centsToDollars(departure.priceCents),
        noteEn: departure.noteEn ?? '',
        noteMn: departure.noteMn ?? '',
      }
    : { startDate: '', capacity: '', price: '', noteEn: '', noteMn: '' };
}

/** Field errors use the server's names (startDate, capacity, priceCents, noteEn, noteMn). */
export function parseDepartureForm(
  form: DepartureForm,
): { input: DepartureInput; errors?: undefined } | { input?: undefined; errors: FieldErrors } {
  const errors: FieldErrors = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate) || Number.isNaN(new Date(`${form.startDate}T00:00:00Z`).getTime())) {
    errors.startDate = 'Pick a start date';
  }
  const capacity = parseInteger(form.capacity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000) errors.capacity = 'Enter 1 to 1000';
  const cents = dollarsToCents(form.price);
  if (cents === null || Number.isNaN(cents) || cents > 100_000_000) errors.priceCents = 'Enter a price like 2350';
  if (form.noteEn.length > 500) errors.noteEn = 'At most 500 characters';
  if (form.noteMn.length > 500) errors.noteMn = 'At most 500 characters';
  if (Object.keys(errors).length > 0) return { errors };

  return {
    input: {
      startDate: form.startDate,
      capacity,
      priceCents: cents as number,
      noteEn: orNull(form.noteEn),
      noteMn: orNull(form.noteMn),
    },
  };
}

/** Soonest first, like the server. */
export function sortDepartures(departures: readonly AdminDeparture[]): AdminDeparture[] {
  return [...departures].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------------------------------------------
// Draft -> payload, validation, dirty check
// ---------------------------------------------------------------------------------------------------

const orNull = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

function parseInteger(value: string): number {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/**
 * Problems the browser can see before sending anything, keyed like the server's `fields`. A draft with
 * problems is not sent, because `draftToPayload` would turn a typo into a different valid value.
 */
export function clientErrors(draft: TourDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const days = parseInteger(draft.days);
  if (!Number.isInteger(days) || days < 1 || days > 60) errors.days = 'Enter a whole number from 1 to 60';
  if (draft.maxGroup.trim() !== '') {
    const maxGroup = parseInteger(draft.maxGroup);
    if (!Number.isInteger(maxGroup) || maxGroup < 1 || maxGroup > 1000) {
      errors.maxGroup = 'Enter a whole number from 1 to 1000, or leave it empty';
    }
  }
  const cents = dollarsToCents(draft.price);
  if (cents !== null && (Number.isNaN(cents) || cents > 100_000_000)) {
    errors.priceFromCents = 'Enter a price like 2350 or 2350.50';
  }
  draft.itinerary.forEach((day, index) => {
    if (day.panoramaUrl.trim() !== '' && !panoramaEmbedUrl(day.panoramaUrl)) {
      errors[`itinerary.${index}.panoramaUrl`] = 'Not a Street View embed code. In Google Maps open Street View, then Share → Embed a map → Copy HTML';
    }
  });
  return errors;
}

/** The PUT body. Call it only when `clientErrors` is empty. */
export function draftToPayload(draft: TourDraft, updatedAt: string): TourPayload {
  const cents = dollarsToCents(draft.price);
  return {
    updatedAt,
    slug: draft.slug,
    region: draft.region,
    days: parseInteger(draft.days),
    seasons: draft.seasons,
    difficulty: draft.difficulty === '' ? null : draft.difficulty,
    maxGroup: draft.maxGroup.trim() === '' ? null : parseInteger(draft.maxGroup),
    nameEn: draft.nameEn.trim(),
    nameMn: orNull(draft.nameMn),
    typeEn: draft.typeEn.trim(),
    typeMn: orNull(draft.typeMn),
    timingEn: draft.timingEn.trim(),
    timingMn: orNull(draft.timingMn),
    introductionEn: draft.introductionEn.trim(),
    introductionMn: orNull(draft.introductionMn),
    priceFromCents: cents,
    inclusions: draft.inclusions.map((item) => {
      const textMn = item.textMn.trim();
      return {
        kind: item.kind,
        textEn: item.textEn.trim(),
        ...(textMn === '' ? {} : { textMn }),
      };
    }),
    featured: draft.featured,
    itinerary: draft.itinerary.map((day) => ({
      ...(day.id ? { id: day.id } : {}),
      daysLabelEn: day.daysLabelEn.trim(),
      daysLabelMn: orNull(day.daysLabelMn),
      titleEn: day.titleEn.trim(),
      titleMn: orNull(day.titleMn),
      descriptionEn: day.descriptionEn.trim(),
      descriptionMn: orNull(day.descriptionMn),
      placeEn: day.placeEn.trim(),
      placeMn: orNull(day.placeMn),
      overnightEn: orNull(day.overnightEn),
      overnightMn: orNull(day.overnightMn),
      driveEn: orNull(day.driveEn),
      driveMn: orNull(day.driveMn),
      meals: day.meals,
      photoId: day.photoId,
      panoramaUrl: panoramaEmbedUrl(day.panoramaUrl),
    })),
  };
}

/** True when the draft differs from the last saved one. Compares values, so typing and undoing is clean. */
export function isDirty(draft: TourDraft, saved: TourDraft): boolean {
  return JSON.stringify(draft) !== JSON.stringify(saved);
}

// ---------------------------------------------------------------------------------------------------
// Itinerary and inclusion list edits (pure: they return new arrays)
// ---------------------------------------------------------------------------------------------------

/** Moves the item at `from` to `to` (both clamped to the list); an out-of-range `from` changes nothing. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from < 0 || from >= next.length) return next;
  const target = Math.max(0, Math.min(next.length - 1, to));
  if (target === from) return next;
  const [moved] = next.splice(from, 1);
  next.splice(target, 0, moved);
  return next;
}

export function moveDay(days: readonly DayDraft[], from: number, to: number): DayDraft[] {
  return moveItem(days, from, to);
}

export function addDay(days: readonly DayDraft[]): DayDraft[] {
  return [...days, emptyDay(days.length)];
}

export function removeDay(days: readonly DayDraft[], index: number): DayDraft[] {
  return days.filter((_, position) => position !== index);
}

export function addInclusion(items: readonly InclusionDraft[], kind: InclusionDraft['kind']): InclusionDraft[] {
  return [...items, { key: newKey(), kind, textEn: '', textMn: '' }];
}

// ---------------------------------------------------------------------------------------------------
// Field errors
// ---------------------------------------------------------------------------------------------------

export type FieldErrors = Record<string, string>;

/** The DOM id of the input for a dotted field path, e.g. "itinerary.2.titleEn" -> "f-itinerary-2-titleEn". */
export function fieldDomId(path: string): string {
  return `f-${path.replace(/\./g, '-')}`;
}

export function fieldError(fields: FieldErrors | null | undefined, path: string): string | undefined {
  return fields?.[path];
}

/** The order the sections appear in on the page; used to find "the first error". */
const SECTION_ORDER = [
  'nameEn',
  'nameMn',
  'typeEn',
  'typeMn',
  'timingEn',
  'timingMn',
  'introductionEn',
  'introductionMn',
  'region',
  'difficulty',
  'maxGroup',
  'days',
  'seasons',
  'slug',
  'photos',
  'priceFromCents',
  'itinerary',
  'inclusions',
];

function pathRank(path: string): [number, number, string] {
  const [head, second, ...rest] = path.split('.');
  const top = SECTION_ORDER.indexOf(head);
  const index = second !== undefined && /^\d+$/.test(second) ? Number(second) : -1;
  return [top === -1 ? SECTION_ORDER.length : top, index, rest.join('.')];
}

/** Field paths in page order. */
function sortedPaths(fields: FieldErrors | null | undefined): string[] {
  return Object.keys(fields ?? {}).sort((a, b) => {
    const [aTop, aIndex, aRest] = pathRank(a);
    const [bTop, bIndex, bRest] = pathRank(b);
    return aTop - bTop || aIndex - bIndex || aRest.localeCompare(bRest);
  });
}

/** The error that is highest on the page, or undefined when there are none. */
export function firstErrorPath(fields: FieldErrors | null | undefined): string | undefined {
  return sortedPaths(fields)[0];
}

/** The language a field path belongs to, when it ends in En or Mn. */
export function pathLang(path: string): Lang | undefined {
  if (path.endsWith('Mn')) return 'mn';
  if (path.endsWith('En')) return 'en';
  return undefined;
}

// ---------------------------------------------------------------------------------------------------
// Publish checklist
// ---------------------------------------------------------------------------------------------------

export type ChecklistItem = { path: string; label: string };

/** DOM id of the wrapper around the EN and MN inputs of one text field ("nameEn" / "nameMn" -> "w-name"). */
export function fieldWrapId(path: string): string {
  return `w-${path.replace(/(En|Mn)$/, '').replace(/\./g, '-')}`;
}

/**
 * Element ids to try, in order, when scrolling to the field at `path`: the input, the wrapper of its
 * language tabs (when the other language is showing), and finally its section.
 */
export function fieldTargetIds(path: string): string[] {
  const head = path.split('.')[0];
  const section =
    head === 'photos'
      ? 'section-photos'
      : head === 'itinerary'
        ? 'section-itinerary'
        : head === 'inclusions'
          ? 'section-inclusions'
          : 'section-basics';
  return [fieldDomId(path), fieldWrapId(path), section];
}

const CHECKLIST_LABELS: Record<string, string> = {
  nameEn: 'English name',
  typeEn: 'English tour type',
  timingEn: 'English timing',
  introductionEn: 'English introduction',
  region: 'Region',
  days: 'Number of days',
  seasons: 'At least one season',
  photos: 'At least one photo',
  itinerary: 'At least one itinerary day',
};

const CHECKLIST_FIELDS: Record<string, string> = {
  title: 'title',
  description: 'description',
  alt: 'alt text',
};

/** Turns the `fields` of a 422 NOT_PUBLISHABLE into a readable list, in page order. */
export function publishChecklist(fields: FieldErrors | null | undefined): ChecklistItem[] {
  return sortedPaths(fields).map((path) => {
    const parts = path.split('.');
    const direct = CHECKLIST_LABELS[path];
    if (direct) return { path, label: direct };
    const index = Number(parts[1]);
    const leaf = (parts[2] ?? '').replace(/En$/, '');
    const what = CHECKLIST_FIELDS[leaf] ?? leaf;
    if (parts[0] === 'photos' && Number.isInteger(index)) return { path, label: `Photo ${index + 1} ${what}` };
    if (parts[0] === 'itinerary' && Number.isInteger(index)) {
      return { path, label: `Day ${index + 1} English ${what}` };
    }
    return { path, label: fields?.[path] ?? path };
  });
}

// ---------------------------------------------------------------------------------------------------
// Clearing errors once the field is edited
// ---------------------------------------------------------------------------------------------------

/** The draft value a field error is about, as a comparable string; undefined when the path is not in the draft. */
function valueAtPath(draft: TourDraft, path: string): string | undefined {
  const [head, second, third] = path.split('.');
  if (head === 'priceFromCents') return draft.price;
  if ((head === 'itinerary' || head === 'inclusions') && second !== undefined) {
    const item = (draft[head] as unknown as Array<Record<string, unknown>>)[Number(second)];
    return item === undefined || third === undefined ? undefined : JSON.stringify(item[third]);
  }
  const value = (draft as unknown as Record<string, unknown>)[head];
  return value === undefined ? undefined : JSON.stringify(value);
}

const keysOf = (items: ReadonlyArray<{ key: string }>) => items.map((item) => item.key).join('|');

/**
 * Drops the errors whose field was edited between `before` and `after`. Errors on a list that was reordered,
 * added to or removed from are dropped too, since their index no longer points at the same item.
 */
export function pruneErrors(errors: FieldErrors, before: TourDraft, after: TourDraft): FieldErrors {
  const itineraryMoved = keysOf(before.itinerary) !== keysOf(after.itinerary);
  const inclusionsMoved = keysOf(before.inclusions) !== keysOf(after.inclusions);
  const kept: FieldErrors = {};
  for (const [path, message] of Object.entries(errors)) {
    const head = path.split('.')[0];
    if ((head === 'itinerary' && itineraryMoved) || (head === 'inclusions' && inclusionsMoved)) continue;
    if (valueAtPath(before, path) !== valueAtPath(after, path)) continue;
    kept[path] = message;
  }
  return kept;
}

// ---------------------------------------------------------------------------------------------------
// Completeness and preview
// ---------------------------------------------------------------------------------------------------

const hasText = (value: string) => value.trim() !== '';
const share = (values: string[]) =>
  values.length === 0 ? 0 : Math.round((values.filter(hasText).length * 100) / values.length);

/** The server's rule 11 on the draft, so the preview updates while typing. The saved value comes from the server. */
export function draftCompleteness(draft: TourDraft): { en: number; mn: number } {
  return {
    en: share([
      draft.nameEn,
      draft.typeEn,
      draft.timingEn,
      draft.introductionEn,
      ...draft.itinerary.flatMap((day) => [day.titleEn, day.descriptionEn]),
    ]),
    mn: share([
      draft.nameMn,
      draft.typeMn,
      draft.timingMn,
      draft.introductionMn,
      ...draft.itinerary.flatMap((day) => [day.titleMn, day.descriptionMn]),
    ]),
  };
}

/** The Mongolian fields that are empty, so the MN site falls back to English. */
export function missingMn(value: string): boolean {
  return !hasText(value);
}

export const MN_MISSING_HINT = 'Mongolian version missing. The MN site will show English until it’s added.';

export type PreviewModel = {
  coverUrl: string | null;
  region: RegionId;
  title: string;
  subtitle: string;
  days: number | null;
  difficulty: TourDifficulty | null;
  maxGroup: number | null;
  priceCents: number | null;
  photoCount: number;
  itinerary: Array<{ key: string; label: string; title: string }>;
};

/** Mongolian text with English as the fallback, like the MN site. */
const localized = (en: string, mn: string, lang: Lang) => (lang === 'mn' && hasText(mn) ? mn.trim() : en.trim());

export function previewModel(
  draft: TourDraft,
  lang: Lang,
  tour: Pick<AdminTour, 'photos' | 'departures'>,
): PreviewModel {
  const days = parseInteger(draft.days);
  const cents = dollarsToCents(draft.price);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = tour.departures.filter((departure) => departure.startDate >= today).map((d) => d.priceCents);
  const fallbackPrice = upcoming.length > 0 ? Math.min(...upcoming) : null;
  const subtitle = [
    localized(draft.typeEn, draft.typeMn, lang),
    localized(draft.timingEn, draft.timingMn, lang),
  ]
    .filter((part) => part !== '')
    .join(' · ');

  return {
    coverUrl: tour.photos[0]?.url ?? null,
    region: draft.region,
    title: localized(draft.nameEn, draft.nameMn, lang),
    subtitle,
    days: Number.isInteger(days) && days > 0 ? days : null,
    difficulty: draft.difficulty === '' ? null : draft.difficulty,
    maxGroup: draft.maxGroup.trim() === '' ? null : parseInteger(draft.maxGroup) || null,
    priceCents: cents === null ? fallbackPrice : Number.isNaN(cents) ? null : cents,
    photoCount: tour.photos.length,
    itinerary: draft.itinerary.map((day) => ({
      key: day.key,
      label: localized(day.daysLabelEn, day.daysLabelMn, lang),
      title: localized(day.titleEn, day.titleMn, lang),
    })),
  };
}

import { INTERESTS, REGIONS, SEASONS, type Interest, type RegionId, type SeasonId } from '@cirrus/db/types';

/*
 * The data side of the Gear page: the API shapes, the form draft and the pure helpers that turn one into the other.
 * No React and no network here, so everything can be tested without a browser.
 */

/** One item as GET /api/admin/gear returns it (same shape as AdminGearItem in @cirrus/db). */
export type AdminGearItem = {
  id: string;
  nameEn: string;
  nameMn: string | null;
  whyEn: string;
  whyMn: string | null;
  priceCents: number;
  /** Empty until a photo is uploaded; such an item cannot be active. */
  photoUrl: string;
  merch: boolean;
  essential: boolean;
  /** Empty = any. */
  regions: RegionId[];
  seasons: SeasonId[];
  interests: Interest[];
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

/** The body of PUT /api/admin/gear/:id. */
export type GearUpdateBody = Pick<
  AdminGearItem,
  'nameEn' | 'nameMn' | 'whyEn' | 'whyMn' | 'priceCents' | 'merch' | 'essential' | 'regions' | 'seasons' | 'interests' | 'photoUrl'
> & { updatedAt: string };

/** The body of POST /api/admin/gear. */
export type GearCreateBody = Omit<GearUpdateBody, 'updatedAt'> & { id: string };

export type FieldErrors = Record<string, string>;

export const GEAR_ID_PATTERN = /^[a-z0-9-]{2,40}$/;
export const RESERVED_GEAR_IDS: readonly string[] = ['order'];
export const MAX_PRICE_CENTS = 100_000_000;

export const REGION_OPTIONS: readonly { value: RegionId; label: string }[] = REGIONS.map((region) => ({
  value: region.id,
  label: region.name,
}));
export const SEASON_OPTIONS: readonly { value: SeasonId; label: string }[] = SEASONS.map((season) => ({
  value: season.id,
  label: season.label,
}));
export const INTEREST_OPTIONS: readonly { value: Interest; label: string }[] = INTERESTS.map((interest) => ({
  value: interest,
  label: interest,
}));

// ---------------------------------------------------------------------------------------------------
// Price
// ---------------------------------------------------------------------------------------------------

/** 1800 -> "18.00". */
export function centsToDollars(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const fraction = String(Math.abs(cents % 100)).padStart(2, '0');
  return `${whole}.${fraction}`;
}

/** 1800 -> "$18.00", 123456 -> "$1,234.56". */
export function formatPrice(cents: number): string {
  const [whole, fraction] = centsToDollars(cents).split('.');
  return `$${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`;
}

/**
 * What staff type in the price box ("18", "18.5", "$18.50", "1,200") as whole cents, or null when it is not a price:
 * empty, negative, more than two decimals or above the server limit. Parsed as text so 0.29 never becomes 28.999…
 */
export function dollarsToCents(text: string): number | null {
  const trimmed = text.trim().replace(/^\$/, '');
  // A comma is only a thousands separator ("1,200"); "18,5" is a decimal comma, which we do not guess at.
  if (trimmed.includes(',') && !/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(trimmed)) return null;
  const cleaned = trimmed.replace(/,/g, '');
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || '0');
  return cents <= MAX_PRICE_CENTS ? cents : null;
}

// ---------------------------------------------------------------------------------------------------
// Id
// ---------------------------------------------------------------------------------------------------

/** Why an id cannot be used, or null when it can. Mirrors gearIdSchema in @cirrus/db; the server has the last word. */
export function idError(id: string): string | null {
  if (!GEAR_ID_PATTERN.test(id)) return 'Use 2-40 lowercase letters, digits or hyphens.';
  if (id.startsWith('-') || id.endsWith('-')) return 'Must not start or end with a hyphen.';
  if (RESERVED_GEAR_IDS.includes(id)) return 'This id is reserved. Pick another.';
  return null;
}

/** "Down Jacket (XL)" -> "down-jacket-xl"; '' when the name has no Latin letters or digits (e.g. Mongolian only). */
export function suggestId(name: string): string {
  const slug = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  if (slug.length < 2) return '';
  return RESERVED_GEAR_IDS.includes(slug) ? `${slug}-item` : slug;
}

// ---------------------------------------------------------------------------------------------------
// Table helpers
// ---------------------------------------------------------------------------------------------------

const regionNames = new Map<string, string>(REGIONS.map((region) => [region.id, region.name]));
const seasonNames = new Map<string, string>(SEASONS.map((season) => [season.id, season.label]));

/** The chips of a table row: Merch, Essential, then regions and seasons. An empty list means "any", so no chip. */
export function tagSummary(item: Pick<AdminGearItem, 'merch' | 'essential' | 'regions' | 'seasons'>): string[] {
  return [
    ...(item.merch ? ['Merch'] : []),
    ...(item.essential ? ['Essential'] : []),
    ...item.regions.map((region) => regionNames.get(region) ?? region),
    ...item.seasons.map((season) => seasonNames.get(season) ?? season),
  ];
}

/** Item ids after moving one item to another item's place (what a drop does). Unknown ids change nothing. */
export function reorderedIds(ids: readonly string[], activeId: string, overId: string): string[] {
  const from = ids.indexOf(activeId);
  const to = ids.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** The list in the order of `ids`, with `sortOrder` renumbered to match. */
export function applyOrder(items: readonly AdminGearItem[], ids: readonly string[]): AdminGearItem[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return ids.flatMap((id, index) => {
    const item = byId.get(id);
    return item ? [{ ...item, sortOrder: index }] : [];
  });
}

/** Replaces an item with its saved version, or appends it when it is new. */
export function upsertItem(items: readonly AdminGearItem[], saved: AdminGearItem): AdminGearItem[] {
  return items.some((item) => item.id === saved.id)
    ? items.map((item) => (item.id === saved.id ? saved : item))
    : [...items, saved];
}

// ---------------------------------------------------------------------------------------------------
// Form draft
// ---------------------------------------------------------------------------------------------------

/** What the drawer edits: text as typed, price in dollars. */
export type GearDraft = {
  id: string;
  nameEn: string;
  nameMn: string;
  whyEn: string;
  whyMn: string;
  price: string;
  merch: boolean;
  essential: boolean;
  regions: RegionId[];
  seasons: SeasonId[];
  interests: Interest[];
  photoUrl: string;
};

export function emptyDraft(): GearDraft {
  return {
    id: '',
    nameEn: '',
    nameMn: '',
    whyEn: '',
    whyMn: '',
    price: '',
    merch: false,
    essential: false,
    regions: [],
    seasons: [],
    interests: [],
    photoUrl: '',
  };
}

export function toDraft(item: AdminGearItem): GearDraft {
  return {
    id: item.id,
    nameEn: item.nameEn,
    nameMn: item.nameMn ?? '',
    whyEn: item.whyEn,
    whyMn: item.whyMn ?? '',
    price: centsToDollars(item.priceCents),
    merch: item.merch,
    essential: item.essential,
    regions: item.regions,
    seasons: item.seasons,
    interests: item.interests,
    photoUrl: item.photoUrl,
  };
}

/** Client-side checks that give an answer before the request; the server checks everything again. */
export function validateDraft(draft: GearDraft, options: { creating: boolean }): FieldErrors {
  const errors: FieldErrors = {};
  if (options.creating) {
    const problem = idError(draft.id.trim());
    if (problem) errors.id = problem;
  }
  if (!draft.nameEn.trim()) errors.nameEn = 'Required';
  if (!draft.whyEn.trim()) errors.whyEn = 'Required';
  if (dollarsToCents(draft.price) === null) errors.priceCents = 'Enter a price like 18 or 18.50';
  return errors;
}

type DraftFields = Omit<GearCreateBody, 'id' | 'photoUrl'>;

function draftFields(draft: GearDraft): DraftFields {
  return {
    nameEn: draft.nameEn.trim(),
    nameMn: draft.nameMn.trim() || null,
    whyEn: draft.whyEn.trim(),
    whyMn: draft.whyMn.trim() || null,
    // validateDraft runs first; 0 only keeps the type a number.
    priceCents: dollarsToCents(draft.price) ?? 0,
    merch: draft.merch,
    essential: draft.essential,
    regions: draft.regions,
    seasons: draft.seasons,
    interests: draft.interests,
  };
}

export function draftToCreate(draft: GearDraft): GearCreateBody {
  return { id: draft.id.trim(), ...draftFields(draft), photoUrl: draft.photoUrl };
}

/** `updatedAt` is the value the editor loaded: the server refuses the save if the item changed since. */
export function draftToUpdate(draft: GearDraft, updatedAt: string): GearUpdateBody {
  return { ...draftFields(draft), photoUrl: draft.photoUrl, updatedAt };
}

/** The saved item as a PUT body, with changes on top. Used where only one field changes (the photo). */
export function itemToUpdate(item: AdminGearItem, changes: Partial<GearUpdateBody> = {}): GearUpdateBody {
  return { ...draftToUpdate(toDraft(item), item.updatedAt), ...changes };
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');

/** Whether the form differs from the saved item (or, for a new item, from a blank form). */
export function isDirty(draft: GearDraft, item: AdminGearItem | null): boolean {
  const saved = item ? toDraft(item) : emptyDraft();
  return (
    draft.id !== saved.id ||
    draft.nameEn !== saved.nameEn ||
    draft.nameMn !== saved.nameMn ||
    draft.whyEn !== saved.whyEn ||
    draft.whyMn !== saved.whyMn ||
    // "18" and "18.00" are the same price.
    (dollarsToCents(draft.price) ?? draft.price) !== (dollarsToCents(saved.price) ?? saved.price) ||
    draft.merch !== saved.merch ||
    draft.essential !== saved.essential ||
    draft.photoUrl !== saved.photoUrl ||
    !sameList(draft.regions, saved.regions) ||
    !sameList(draft.seasons, saved.seasons) ||
    !sameList(draft.interests, saved.interests)
  );
}

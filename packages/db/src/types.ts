// Types only, no imports: frontends may `import type` from '@cirrus/db/types' without pulling in server code.

export type DeliveryMethod = 'pickup' | 'hotel';
export type PaymentMethod = 'card' | 'qpay' | 'bank';

export type OrderRequest = {
  items: { id: string; quantity: number }[];
  contact: { name: string; email: string; phone: string };
  delivery: { method: 'pickup' } | { method: 'hotel'; address: string; date: string };
  payment: PaymentMethod;
  notes: string;
  /** The total the customer saw, in US cents. The back-end should recompute it and reject a mismatch. */
  expectedTotalCents: number;
};

export type OrderConfirmation = {
  orderId: string;
  status: 'pending_payment';
};

/** Trip-planner request. Gear carries ids and quantities only: names and prices come from the database. */
export type BookingRequest = {
  direction: 'inbound' | 'outbound';
  /** Inbound only: a published tour. */
  tourSlug?: string;
  /** Inbound only: an upcoming departure of `tourSlug`. */
  departureId?: string;
  /** Outbound only. */
  destination?: string;
  /** ISO dates, YYYY-MM-DD. */
  dateFrom?: string;
  dateTo?: string;
  datesFlexible: boolean;
  adults: number;
  children: number;
  interests: string[];
  /** At least one DIETARY_OPTIONS entry. 'None' stands alone. */
  dietary: string[];
  /** Free text for 'Other'; present only when `dietary` includes 'Other'. */
  dietaryOther?: string;
  notes: string;
  gift: boolean;
  contact: { name: string; email: string; phone?: string };
  preferredChannel: 'email' | 'whatsapp' | 'phone';
  gear: { id: string; quantity: number }[];
};

export type BookingConfirmation = {
  /** The booking code, "BK-…". */
  reference: string;
  status: 'new';
};

// ---- Catalog (tours, gear): constants and English DTOs ----

/** Tour regions, in the order the site lists them. Same ids as the `tour_region` enum. */
export const REGIONS = [
  { id: 'gobi', name: 'Gobi Desert' },
  { id: 'altai', name: 'Altai Mountains' },
  { id: 'khuvsgul', name: 'Lake Khövsgöl' },
  { id: 'central', name: 'Central Mongolia' },
] as const;

/** Same ids as the `season` enum. */
export const SEASONS = [
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'autumn', label: 'Autumn' },
  { id: 'winter', label: 'Winter' },
] as const;

/** Trip-planner interests. Gear items are tagged with these (free text in the database). */
export const INTERESTS = [
  'Horse riding',
  'Ger stays',
  'Nomad families',
  'Wildlife',
  'Photography',
  'Hiking',
  'Naadam & festivals',
  'Local food',
  'Comfort stays',
  'Family-friendly',
] as const;

/** Meals included on a tour day. */
export const MEALS = ['breakfast', 'lunch', 'dinner'] as const;

export type RegionId = (typeof REGIONS)[number]['id'];
export type SeasonId = (typeof SEASONS)[number]['id'];
export type Interest = (typeof INTERESTS)[number];

/** Trip-planner dietary preferences and allergies. 'None' excludes the rest; 'Other' asks for free text. */
export const DIETARY_OPTIONS = [
  'None',
  'Vegetarian',
  'Vegan',
  'Gluten-free',
  'Dairy-free',
  'Nut allergy',
  'Halal',
  'Other',
] as const;

export type DietaryOption = (typeof DIETARY_OPTIONS)[number];
export type Meal = (typeof MEALS)[number];
export type TourDifficulty = 'easy' | 'moderate' | 'challenging';

export type InclusionDTO = {
  kind: 'included' | 'excluded';
  textEn: string;
  textMn?: string;
};

export type PhotoDTO = {
  /** Site-relative or absolute URL, e.g. "/photos/gobi-dunes.webp". */
  url: string;
  alt: string;
};

export type ItineraryStopDTO = {
  /** Label such as "Days 1–2". */
  days: string;
  title: string;
  description: string;
  place: string;
  photo: PhotoDTO | null;
  overnight: string | null;
  /** Distance or drive time. */
  drive: string | null;
  meals: Meal[];
  /** Google Street View embed address for the 360° view, null when the stop has none. */
  panoramaUrl: string | null;
};

/**
 * The Street View embed address in what the admin pasted: the whole `<iframe>` code from Google Maps
 * (Share → Embed a map) or just its `src`. Null for anything else, an ordinary map embed included.
 * The web app puts this address in an iframe, so only Google's embed page may ever pass.
 */
export function panoramaEmbedUrl(input: string): string | null {
  const source = (/\bsrc=["']([^"']+)["']/i.exec(input)?.[1] ?? input).trim().replaceAll('&amp;', '&');
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.origin !== 'https://www.google.com' || url.pathname !== '/maps/embed' || url.username || url.password) return null;
  const pb = url.searchParams.get('pb') ?? '';
  // Street View embeds carry a panorama block (!6m…!1m…!1s<panorama id>); plain maps and places do not.
  if (!/!6m\d+!1m\d+!1s[^!]+/.test(pb)) return null;
  return url.href;
}

export type DepartureDTO = {
  id: string;
  /** ISO date, YYYY-MM-DD. */
  startDate: string;
  capacity: number;
  seatsTaken: number;
  /** capacity - seatsTaken, never below 0. */
  seatsLeft: number;
  /** Price per person in US cents. */
  priceCents: number;
  note: string | null;
};

/**
 * A tour's looping card clip (muted, no controls) and its poster frame. The `small` variants are for screens up to
 * 760px; uploads from the admin have none, and the site then uses the full-size files.
 */
export type TourVideoDTO = {
  /** MP4 (H.264). Site-relative or absolute URL. */
  url: string;
  /** A still frame shown before and under the clip. */
  posterUrl: string;
  smallUrl?: string;
  posterSmallUrl?: string;
};

/** Average of the approved reviews of a tour, to 1 decimal (half up), and how many there are. */
export type TourRatingDTO = {
  average: number;
  count: number;
};

/** Replaces the web's `Tour`. Only `photo` differs in shape: `{ url, alt }` instead of `{ file, alt }`. */
export type TourDTO = {
  /** The tour slug, used in URLs. */
  id: string;
  name: string;
  region: RegionId;
  days: number;
  seasons: SeasonId[];
  timing: string;
  type: string;
  introduction: string;
  /** Cover photo (position 0), null when the tour has no photos yet. */
  photo: PhotoDTO | null;
  /** All photos in display order; the first is the cover. */
  photos: PhotoDTO[];
  /** Shown in the home page carousel. */
  featured: boolean;
  /** The card clip, null when the tour has none. */
  video: TourVideoDTO | null;
  itinerary: ItineraryStopDTO[];
  difficulty: TourDifficulty | null;
  maxGroup: number | null;
  priceFromCents: number | null;
  inclusions: InclusionDTO[];
  /** Upcoming departures only, soonest first. */
  departures: DepartureDTO[];
  /** Approved reviews only; null when the tour has none. */
  rating: TourRatingDTO | null;
};

// ---- Reviews ----

/** `POST /api/reviews` body, after validation. Optional fields are omitted, never empty strings. */
export type ReviewRequest = {
  /** A published tour. Omit for a review of the company in general. */
  tourSlug?: string;
  name: string;
  /** ISO 3166-1 alpha-2, upper case. */
  countryCode?: string;
  /** Whole number, 1 to 5. */
  rating: number;
  text: string;
  /** "YYYY-MM", not after the current month in Asia/Ulaanbaatar. */
  tripMonth?: string;
  /** Private. Never returned. */
  email?: string;
};

/** An approved review as the public site sees it. Never carries `email`, `status` or moderation fields. */
export type PublicReviewDTO = {
  id: string;
  /** Null for a general review, or when the tour is not published. */
  tourSlug: string | null;
  tourName: string | null;
  name: string;
  countryCode: string | null;
  rating: number;
  text: string;
  tripMonth: string | null;
  /** ISO timestamp. */
  createdAt: string;
};

export type ReviewListDTO = {
  reviews: PublicReviewDTO[];
  /** Opaque cursor for the next page, null on the last page. */
  nextCursor: string | null;
};

export type ReviewConfirmation = {
  status: 'pending';
};

/** Replaces the web's `GearItem`. Optional fields are omitted, not null, when the database has no value. */
export type GearItemDTO = {
  id: string;
  name: string;
  why: string;
  priceCents: number;
  photoUrl: string;
  /** False for items hidden from the shop; `getGearByIds` still returns them. */
  active: boolean;
  merch?: boolean;
  essential?: boolean;
  regions?: RegionId[];
  seasons?: SeasonId[];
  interests?: string[];
};

// ---- Site settings: keys and types (the zod schemas live in settings.ts) ----

/** Every setting key, in the order the admin page lists them. */
export const SETTING_KEYS = [
  'inquiryEmail',
  'whatsappNumber',
  'messengerPage',
  'notifyEmails',
  'bankTransferDetails',
  'adminUrl',
  'siteUrl',
] as const;

/** The keys `GET /api/settings` may expose to the public web site. Everything else stays private. */
export const PUBLIC_SETTING_KEYS = [
  'inquiryEmail',
  'whatsappNumber',
  'messengerPage',
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];
export type PublicSettingKey = (typeof PUBLIC_SETTING_KEYS)[number];

/** All settings with defaults filled in. An empty string (or empty list) means "not set". */
export type SiteSettings = {
  inquiryEmail: string;
  /** Digits only, 8 to 15, no plus sign. */
  whatsappNumber: string;
  /** A Messenger page name or id. */
  messengerPage: string;
  /** 1 to 5 addresses when set; empty when not set. */
  notifyEmails: string[];
  bankTransferDetails: string;
  adminUrl: string;
  siteUrl: string;
};

/** What the public web site may see. */
export type PublicSettings = Pick<SiteSettings, PublicSettingKey>;

/** A partial update: only the keys present are written. */
export type SettingsPatch = Partial<SiteSettings>;

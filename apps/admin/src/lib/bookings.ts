export type BookingStatus = 'new' | 'contacted' | 'confirmed' | 'cancelled';

export const BOOKING_STATUSES: readonly BookingStatus[] = ['new', 'contacted', 'confirmed', 'cancelled'];

/**
 * Allowed staff status changes. Mirrors `BOOKING_TRANSITIONS` in `packages/db/src/bookings.ts`, which the SPA
 * cannot import. The server is the authority; this only decides which buttons to offer.
 */
export const BOOKING_TRANSITIONS: Readonly<Record<BookingStatus, readonly BookingStatus[]>> = {
  new: ['contacted', 'confirmed', 'cancelled'],
  contacted: ['confirmed', 'cancelled'],
  confirmed: ['cancelled'],
  cancelled: ['new'],
};

export function allowedBookingTransitions(status: BookingStatus): readonly BookingStatus[] {
  return BOOKING_TRANSITIONS[status];
}

/** "just now", "5 min ago", "2 h ago", "3 d ago". Future times read as "just now". */
export function receivedAgo(value: string | Date, now: Date = new Date()): string {
  const seconds = Math.max(0, Math.floor((now.getTime() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

export type BookingLike = {
  direction: 'inbound' | 'outbound';
  tourName: string | null;
  destination: string | null;
  interests: readonly string[];
  notes: string;
  dateFrom: string | null;
  dateTo: string | null;
  datesFlexible: boolean;
  adults: number;
  children: number;
};

const CUSTOM_SUMMARY_MAX = 60;

/** The tour name, "Outbound: <destination>", or "Custom: <interests or the start of the message>". */
export function bookingTitle(booking: BookingLike): string {
  if (booking.direction === 'outbound') return `Outbound: ${booking.destination?.trim() || 'destination not given'}`;
  const tour = booking.tourName?.trim();
  if (tour) return tour;
  const interests = booking.interests.filter((interest) => interest.trim() !== '');
  if (interests.length > 0) return `Custom: ${interests.join(', ')}`;
  const notes = booking.notes.replace(/\s+/g, ' ').trim();
  if (notes) {
    return `Custom: ${notes.length > CUSTOM_SUMMARY_MAX ? `${notes.slice(0, CUSTOM_SUMMARY_MAX - 1).trimEnd()}…` : notes}`;
  }
  return 'Custom trip';
}

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function formatDay(value: string): string {
  // Dates are calendar days (YYYY-MM-DD). Format them in UTC so the day never shifts with the viewer's zone.
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

/** "Flexible", "Mar 3, 2027", "Mar 3, 2027 – Mar 9, 2027", with " (flexible)" when a start date is only a wish. */
export function dateLabel(booking: Pick<BookingLike, 'dateFrom' | 'dateTo' | 'datesFlexible'>): string {
  if (!booking.dateFrom) return 'Flexible';
  const range =
    booking.dateTo && booking.dateTo !== booking.dateFrom
      ? `${formatDay(booking.dateFrom)} – ${formatDay(booking.dateTo)}`
      : formatDay(booking.dateFrom);
  return booking.datesFlexible ? `${range} (flexible)` : range;
}

export function travellersLabel(adults: number, children: number): string {
  const parts = [`${adults} ${adults === 1 ? 'adult' : 'adults'}`];
  if (children > 0) parts.push(`${children} ${children === 1 ? 'child' : 'children'}`);
  return parts.join(', ');
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

function greeting(name: string): string {
  const first = firstName(name);
  return first ? `Hi ${first},` : 'Hello,';
}

/**
 * WhatsApp click-to-chat link with a greeting that quotes the booking reference.
 * The phone number must be digits only, in international form without a leading 00 or +.
 * Returns null when the phone has no usable digits.
 */
export function whatsappLink(phone: string | null | undefined, code: string, name: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return null;
  const text = `${greeting(name)} this is Cirrus Tours about your trip request ${code}.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** A mailto link with the booking reference in the subject. */
export function mailtoLink(email: string, code: string, name: string): string {
  const subject = `Your Cirrus Tours trip request ${code}`;
  const body = `${greeting(name)}\n\nThank you for your trip request ${code}.\n\n`;
  return `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

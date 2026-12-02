import { describe, expect, it } from 'vitest';
import {
  BOOKING_STATUSES,
  BOOKING_TRANSITIONS,
  allowedBookingTransitions,
  bookingTitle,
  dateLabel,
  mailtoLink,
  receivedAgo,
  travellersLabel,
  whatsappLink,
  type BookingLike,
} from './bookings';

const base: BookingLike = {
  direction: 'inbound',
  tourName: null,
  destination: null,
  interests: [],
  notes: '',
  dateFrom: null,
  dateTo: null,
  datesFlexible: true,
  adults: 2,
  children: 0,
};

describe('booking transitions', () => {
  it('offers exactly the allowed status changes', () => {
    expect(BOOKING_TRANSITIONS).toEqual({
      new: ['contacted', 'confirmed', 'cancelled'],
      contacted: ['confirmed', 'cancelled'],
      confirmed: ['cancelled'],
      cancelled: ['new'],
    });
    expect(allowedBookingTransitions('confirmed')).toEqual(['cancelled']);
  });

  it('never offers a status as a move to itself', () => {
    for (const status of BOOKING_STATUSES) expect(allowedBookingTransitions(status)).not.toContain(status);
  });
});

describe('receivedAgo', () => {
  const now = new Date('2026-12-01T12:00:00.000Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it('reads just now below a minute, and for times in the future', () => {
    expect(receivedAgo(ago(0), now)).toBe('just now');
    expect(receivedAgo(ago(59_000), now)).toBe('just now');
    expect(receivedAgo(ago(-5 * 60_000), now)).toBe('just now');
  });

  it('switches unit at the boundaries', () => {
    expect(receivedAgo(ago(60_000), now)).toBe('1 min ago');
    expect(receivedAgo(ago(59 * 60_000), now)).toBe('59 min ago');
    expect(receivedAgo(ago(60 * 60_000), now)).toBe('1 h ago');
    expect(receivedAgo(ago(2 * 3_600_000 + 1000), now)).toBe('2 h ago');
    expect(receivedAgo(ago(23 * 3_600_000 + 59 * 60_000), now)).toBe('23 h ago');
    expect(receivedAgo(ago(24 * 3_600_000), now)).toBe('1 d ago');
    expect(receivedAgo(ago(3 * 86_400_000), now)).toBe('3 d ago');
  });

  it('accepts a Date', () => {
    expect(receivedAgo(new Date(now.getTime() - 2 * 3_600_000), now)).toBe('2 h ago');
  });
});

describe('bookingTitle', () => {
  it('uses the tour name for a tour request', () => {
    expect(bookingTitle({ ...base, tourName: 'Gobi Explorer' })).toBe('Gobi Explorer');
  });

  it('names the destination of an outbound trip', () => {
    expect(bookingTitle({ ...base, direction: 'outbound', destination: 'Japan' })).toBe('Outbound: Japan');
  });

  it('summarises a custom request from its interests, then its message', () => {
    expect(bookingTitle({ ...base, interests: ['Culture', 'Photography'], notes: 'ignored' })).toBe('Custom: Culture, Photography');
    expect(bookingTitle({ ...base, notes: '  A quiet\n trip   for two ' })).toBe('Custom: A quiet trip for two');
  });

  it('shortens a long message and falls back to a plain label', () => {
    const title = bookingTitle({ ...base, notes: 'word '.repeat(40) });
    expect(title.startsWith('Custom: word word')).toBe(true);
    expect(title.endsWith('…')).toBe(true);
    expect(title.length).toBeLessThanOrEqual('Custom: '.length + 60);
    expect(bookingTitle(base)).toBe('Custom trip');
  });
});

describe('dateLabel and travellersLabel', () => {
  it('says Flexible without a start date', () => {
    expect(dateLabel(base)).toBe('Flexible');
  });

  it('formats a single day and a range without shifting the day', () => {
    expect(dateLabel({ dateFrom: '2027-03-01', dateTo: null, datesFlexible: false })).toBe('Mar 1, 2027');
    expect(dateLabel({ dateFrom: '2027-03-01', dateTo: '2027-03-09', datesFlexible: false })).toBe('Mar 1, 2027 – Mar 9, 2027');
    expect(dateLabel({ dateFrom: '2027-03-01', dateTo: '2027-03-01', datesFlexible: false })).toBe('Mar 1, 2027');
  });

  it('marks a start date that can still move', () => {
    expect(dateLabel({ dateFrom: '2027-03-01', dateTo: null, datesFlexible: true })).toBe('Mar 1, 2027 (flexible)');
  });

  it('counts travellers with the right plural', () => {
    expect(travellersLabel(1, 0)).toBe('1 adult');
    expect(travellersLabel(2, 1)).toBe('2 adults, 1 child');
    expect(travellersLabel(3, 2)).toBe('3 adults, 2 children');
  });
});

describe('reply links', () => {
  it('builds a WhatsApp link from digits with the reference in the greeting', () => {
    const link = whatsappLink('+976 (99) 11-22-33', 'BK-ABCD2345', 'Ana Maria Lopez');
    expect(link).not.toBeNull();
    const url = new URL(link!);
    expect(url.origin + url.pathname).toBe('https://wa.me/97699112233');
    expect(url.searchParams.get('text')).toBe('Hi Ana, this is Cirrus Tours about your trip request BK-ABCD2345.');
  });

  it('encodes characters that would break the query string', () => {
    const link = whatsappLink('97699112233', 'BK-ABCD2345', 'Zoë & Co')!;
    expect(link).not.toMatch(/[ &]/);
    expect(new URL(link).searchParams.get('text')).toContain('Hi Zoë,');
  });

  it('drops a leading 00 international prefix', () => {
    expect(whatsappLink('0097699112233', 'BK-1', 'A')).toMatch(/^https:\/\/wa\.me\/97699112233\?/);
  });

  it('returns null when there is no phone number', () => {
    expect(whatsappLink(null, 'BK-1', 'A')).toBeNull();
    expect(whatsappLink(undefined, 'BK-1', 'A')).toBeNull();
    expect(whatsappLink('', 'BK-1', 'A')).toBeNull();
    expect(whatsappLink('no phone', 'BK-1', 'A')).toBeNull();
    expect(whatsappLink('000', 'BK-1', 'A')).toBeNull();
  });

  it('greets without a name when the name is blank', () => {
    expect(new URL(whatsappLink('97699112233', 'BK-1', '  ')!).searchParams.get('text')).toMatch(/^Hello, this is/);
  });

  it('builds a mailto link with the reference in the subject', () => {
    const link = mailtoLink('ana+trip@example.com', 'BK-ABCD2345', 'Ana Lopez');
    expect(link.startsWith('mailto:ana%2Btrip@example.com?')).toBe(true);
    const url = new URL(link);
    expect(url.searchParams.get('subject')).toBe('Your Cirrus Tours trip request BK-ABCD2345');
    expect(url.searchParams.get('body')).toContain('Hi Ana,');
    expect(link).not.toContain(' ');
  });
});

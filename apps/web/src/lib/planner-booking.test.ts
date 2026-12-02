import { describe, expect, it } from 'vitest';
import { buildPlannerBooking, localDate, type PlannerBookingValues } from './planner-booking';

const values = (overrides: Partial<PlannerBookingValues> = {}): PlannerBookingValues => ({
  direction: 'inbound',
  tourSlug: 'gobi-desert-odyssey',
  departureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  destination: 'Ignored for inbound',
  dateFrom: new Date(2030, 5, 1),
  dateTo: new Date(2030, 5, 8),
  datesFlexible: false,
  adults: 2,
  children: 1,
  interests: ['Hiking'],
  dietary: ['Vegan'],
  dietaryOther: 'Ignored without Other',
  notes: '  Slow pace, please.  ',
  gift: false,
  contact: { name: '  Ana  ', email: '  ana@example.com  ', phone: '   ' },
  preferredChannel: 'email',
  gear: [{ id: 'rain-jacket', quantity: 2 }],
  ...overrides,
});

describe('buildPlannerBooking', () => {
  it('builds a fixed-date inbound tour and departure booking', () => {
    expect(buildPlannerBooking(values())).toEqual({
      direction: 'inbound',
      tourSlug: 'gobi-desert-odyssey',
      departureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      dateFrom: '2030-06-01',
      dateTo: '2030-06-08',
      datesFlexible: false,
      adults: 2,
      children: 1,
      interests: ['Hiking'],
      dietary: ['Vegan'],
      notes: 'Slow pace, please.',
      gift: false,
      contact: { name: 'Ana', email: 'ana@example.com' },
      preferredChannel: 'email',
      gear: [{ id: 'rain-jacket', quantity: 2 }],
    });
  });

  it('sends trimmed dietary text only with Other', () => {
    const booking = buildPlannerBooking(values({ dietary: ['Gluten-free', 'Other'], dietaryOther: '  No shellfish  ' }));

    expect(booking.dietary).toEqual(['Gluten-free', 'Other']);
    expect(booking.dietaryOther).toBe('No shellfish');
  });

  it('builds an inbound custom flexible booking without a tour or dates', () => {
    const booking = buildPlannerBooking(values({ tourSlug: '', departureId: '', dateFrom: undefined, dateTo: undefined, datesFlexible: true }));

    expect(booking).not.toHaveProperty('tourSlug');
    expect(booking).not.toHaveProperty('departureId');
    expect(booking).not.toHaveProperty('dateFrom');
    expect(booking).not.toHaveProperty('dateTo');
    expect(booking.datesFlexible).toBe(true);
  });

  it('builds an outbound booking without inbound-only fields', () => {
    const booking = buildPlannerBooking(values({ direction: 'outbound', destination: '  Japan  ' }));

    expect(booking.destination).toBe('Japan');
    expect(booking).not.toHaveProperty('tourSlug');
    expect(booking).not.toHaveProperty('departureId');
  });

  it('keeps gift, contact channel, phone and id/quantity-only gear', () => {
    const booking = buildPlannerBooking(values({
      gift: true,
      preferredChannel: 'whatsapp',
      contact: { name: 'Ana', email: 'ana@example.com', phone: ' +976 9900 0000 ' },
      gear: [{ id: 'lamp', quantity: 3, name: 'Ignored' } as { id: string; quantity: number }],
    }));

    expect(booking.gift).toBe(true);
    expect(booking.preferredChannel).toBe('whatsapp');
    expect(booking.contact.phone).toBe('+976 9900 0000');
    expect(booking.gear).toEqual([{ id: 'lamp', quantity: 3 }]);
  });
});

describe('localDate', () => {
  it('uses local calendar components', () => {
    expect(localDate(new Date(2030, 0, 2, 23, 30))).toBe('2030-01-02');
  });
});

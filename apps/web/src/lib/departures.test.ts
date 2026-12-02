import { describe, expect, it } from 'vitest';
import { departureAvailability, departureDateRange, formatDepartureDate, parseDepartureDate } from './departures';

describe('departure helpers', () => {
  it('parses a database date as a local calendar date', () => {
    const date = parseDepartureDate('2027-06-08');
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2027, 5, 8]);
  });

  it('builds an inclusive date range from the tour duration', () => {
    const range = departureDateRange('2027-12-29', 5);
    expect([range.from.getFullYear(), range.from.getMonth(), range.from.getDate()]).toEqual([2027, 11, 29]);
    expect([range.to.getFullYear(), range.to.getMonth(), range.to.getDate()]).toEqual([2028, 0, 2]);
  });

  it('formats dates with the English GB catalog format', () => {
    expect(formatDepartureDate('2027-06-08')).toBe('8 Jun 2027');
  });

  it.each([
    [0, 'Fully booked'],
    [1, 'Last seats · 1 seat left'],
    [3, 'Last seats · 3 seats left'],
    [4, '4 seats left'],
  ])('labels %i available seats', (seatsLeft, label) => {
    expect(departureAvailability(seatsLeft)).toBe(label);
  });
});

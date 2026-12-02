import type { TourDTO } from '@cirrus/db/types';
import { describe, expect, it } from 'vitest';
import { nextPulseDelay, randomBooking, timeAgo } from './booking-pulse';

const tour = (id: string, maxGroup: number | null = 12): TourDTO => ({
  id,
  name: id.toUpperCase(),
  photo: { url: `/photos/${id}.webp`, alt: '' },
  video: null,
  maxGroup,
} as TourDTO);

const fixed = (value: number) => () => value;

describe('booking pulse (demo)', () => {
  it('returns null when there are no tours', () => {
    expect(randomBooking([])).toBeNull();
  });

  it('builds a booking from a tour', () => {
    const booking = randomBooking([tour('gobi')], fixed(0));
    expect(booking).toMatchObject({ tourId: 'gobi', tourName: 'GOBI', photoUrl: '/photos/gobi.webp', travellers: 1, minutesAgo: 1 });
  });

  it('does not repeat the previous tour when another exists', () => {
    const tours = [tour('gobi'), tour('altai')];
    const first = randomBooking(tours, fixed(0))!;
    expect(first.tourId).toBe('gobi');
    expect(randomBooking(tours, fixed(0), first)!.tourId).toBe('altai');
  });

  it('keeps the party within the tour group size', () => {
    expect(randomBooking([tour('small', 2)], fixed(0.99))!.travellers).toBe(2);
  });

  it('waits less before the first notice', () => {
    expect(nextPulseDelay(true, fixed(0.99))).toBeLessThanOrEqual(12_000);
    expect(nextPulseDelay(false, fixed(0))).toBeGreaterThanOrEqual(15_000);
  });

  it.each([
    [1, 'just now'],
    [12, '12 minutes ago'],
    [65, '1 hour ago'],
    [90, '2 hours ago'],
  ])('labels %i minutes', (minutes, label) => {
    expect(timeAgo(minutes)).toBe(label);
  });
});

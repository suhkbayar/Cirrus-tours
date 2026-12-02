import { describe, expect, it } from 'vitest';
import { formatTripMonth, reviewInitial } from './reviews';

describe('admin review helpers', () => {
  it('builds an uppercase avatar initial', () => {
    expect(reviewInitial('  anna')).toBe('A');
    expect(reviewInitial('   ')).toBe('?');
  });

  it('formats the trip month without a local timezone shift', () => {
    expect(formatTripMonth('2026-08')).toBe('August 2026');
    expect(formatTripMonth(null)).toBe('Trip month not provided');
  });
});

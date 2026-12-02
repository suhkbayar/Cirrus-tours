import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import {
  archiveTour,
  createTour,
  duplicateTour,
  listTours,
  restoreTour,
  tourDates,
  tourMeta,
  tourPrice,
} from './tours';

vi.mock('./api', () => ({ api: vi.fn() }));

describe('admin tour helpers', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
  });

  it('formats tour metadata with the region label and pluralized days', () => {
    expect(tourMeta('gobi', 6)).toBe('Gobi Desert · 6 days');
    expect(tourMeta('central', 1)).toBe('Central Mongolia · 1 day');
  });

  it('formats a whole-dollar starting price or an em dash', () => {
    expect(tourPrice(235_000)).toBe('from $2,350');
    expect(tourPrice(235_050)).toBe('from $2,350.50');
    expect(tourPrice(null)).toBe('—');
  });

  it('formats the next date and remaining date count', () => {
    expect(tourDates('2027-03-12', 4)).toBe('Next 12 Mar · 3 more');
    expect(tourDates('2027-03-12', 1)).toBe('Next 12 Mar');
    expect(tourDates(null, 0)).toBe('No dates');
    expect(tourDates('not-a-date', 1)).toBe('No dates');
  });

  it('requests all tours or a server-filtered status', async () => {
    vi.mocked(api).mockResolvedValue([]);

    await listTours('all');
    await listTours('published');

    expect(api).toHaveBeenNthCalledWith(1, '/api/admin/tours');
    expect(api).toHaveBeenNthCalledWith(2, '/api/admin/tours?status=published');
  });

  it('uses the T40 create and action endpoints', async () => {
    vi.mocked(api).mockResolvedValue({ id: 'tour/id', status: 'draft', nameEn: 'New tour' });
    const input = { nameEn: 'New tour', region: 'gobi' as const, days: 5 };

    await createTour(input);
    await duplicateTour('tour/id');
    await archiveTour('tour/id');
    await restoreTour('tour/id');

    expect(api).toHaveBeenNthCalledWith(1, '/api/admin/tours', { body: input });
    expect(api).toHaveBeenNthCalledWith(2, '/api/admin/tours/tour%2Fid/duplicate', { method: 'POST' });
    expect(api).toHaveBeenNthCalledWith(3, '/api/admin/tours/tour%2Fid', { method: 'DELETE' });
    expect(api).toHaveBeenNthCalledWith(4, '/api/admin/tours/tour%2Fid/restore', { method: 'POST' });
  });
});

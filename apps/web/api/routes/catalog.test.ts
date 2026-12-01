import type { GearItemDTO, TourDTO } from '@cirrus/db/types';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', () => ({
  pingDb: vi.fn(),
  listPublishedTours: vi.fn(),
  getPublishedTourBySlug: vi.fn(),
  listActiveGear: vi.fn(),
}));

import { getPublishedTourBySlug, listActiveGear, listPublishedTours } from '@cirrus/db';
import { GET } from '../index.js';

const PUBLIC_CACHE = 'public, s-maxage=300, stale-while-revalidate=86400';

const tour = { id: 'gobi-classic', name: 'Gobi Classic', region: 'gobi', days: 7 } as unknown as TourDTO;
const gear = { id: 'boots', name: 'Boots', priceCents: 9900, active: true } as unknown as GearItemDTO;

const request = (path: string) => new Request(`http://localhost${path}`);

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(listPublishedTours).mockReset();
  vi.mocked(getPublishedTourBySlug).mockReset();
  vi.mocked(listActiveGear).mockReset();
});

describe('GET /api/catalog', () => {
  it('returns 200 with tours, gear and an ISO generatedAt, cached by the CDN', async () => {
    vi.mocked(listPublishedTours).mockResolvedValueOnce([tour]);
    vi.mocked(listActiveGear).mockResolvedValueOnce([gear]);

    const response = await GET(request('/api/catalog'));
    const body = (await response.json()) as { tours: unknown; gear: unknown; generatedAt: string };

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(PUBLIC_CACHE);
    expect(Object.keys(body).sort()).toEqual(['gear', 'generatedAt', 'tours']);
    expect(body.tours).toEqual([tour]);
    expect(body.gear).toEqual([gear]);
    expect(new Date(body.generatedAt).toISOString()).toBe(body.generatedAt);
  });

  it('returns 500 INTERNAL_ERROR with no-store and no error detail when a query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(listPublishedTours).mockRejectedValueOnce(new Error('secret-host.neon.tech refused'));
    vi.mocked(listActiveGear).mockResolvedValueOnce([gear]);

    const response = await GET(request('/api/catalog'));
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect((JSON.parse(text) as { error: { code: string } }).error.code).toBe('INTERNAL_ERROR');
    expect(text).not.toContain('secret-host');
  });
});

describe('GET /api/tours/:slug', () => {
  it('returns 200 with the tour and the public cache header', async () => {
    vi.mocked(getPublishedTourBySlug).mockResolvedValueOnce(tour);

    const response = await GET(request('/api/tours/gobi-classic'));

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(PUBLIC_CACHE);
    expect(await response.json()).toEqual(tour);
    expect(getPublishedTourBySlug).toHaveBeenCalledWith('gobi-classic');
  });

  it('returns 404 TOUR_NOT_FOUND with no-store when there is no published tour for the slug', async () => {
    // The query selects only status = 'published', so draft and archived slugs come back undefined too.
    vi.mocked(getPublishedTourBySlug).mockResolvedValueOnce(undefined);

    const response = await GET(request('/api/tours/draft-tour'));
    const body = (await response.json()) as { error: { code: string; message: unknown } };

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.error.code).toBe('TOUR_NOT_FOUND');
    expect(typeof body.error.message).toBe('string');
    expect(getPublishedTourBySlug).toHaveBeenCalledWith('draft-tour');
  });

  it('returns 500 with no-store when the query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getPublishedTourBySlug).mockRejectedValueOnce(new Error('boom'));

    const response = await GET(request('/api/tours/gobi-classic'));

    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});

import type { SiteSettings } from '@cirrus/db/types';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Keep the real toPublicSettings (the filter under test) and stub only the database read.
vi.mock('@cirrus/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/db')>()),
  getSettings: vi.fn(),
  pingDb: vi.fn(),
}));

import { getSettings } from '@cirrus/db';
import { GET } from '../index.js';

const CACHE = 'public, s-maxage=300, stale-while-revalidate=3600';

const all: SiteSettings = {
  inquiryEmail: 'hello@example.com',
  whatsappNumber: '97699112233',
  messengerPage: 'cirrus.tours',
  notifyEmails: ['PRIVATE-notify@example.com'],
  bankTransferDetails: 'PRIVATE-IBAN-0000',
  adminUrl: 'https://PRIVATE-admin.example.com',
  siteUrl: 'https://PRIVATE-site.example.com',
};

const request = (path: string, init?: RequestInit) => new Request(`http://localhost${path}`, init);

afterEach(() => {
  vi.mocked(getSettings).mockReset();
});

describe('GET /api/settings', () => {
  it('returns exactly the three public keys as a flat object, cached by the CDN', async () => {
    vi.mocked(getSettings).mockResolvedValueOnce(all);

    const response = await GET(request('/api/settings'));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(CACHE);
    expect(body).toEqual({
      inquiryEmail: 'hello@example.com',
      whatsappNumber: '97699112233',
      messengerPage: 'cirrus.tours',
    });
    expect(Object.keys(body)).toHaveLength(3);
  });

  it('never contains notifyEmails, bankTransferDetails, adminUrl or siteUrl, by name or by value', async () => {
    vi.mocked(getSettings).mockResolvedValueOnce(all);

    const text = await (await GET(request('/api/settings'))).text();

    for (const key of ['notifyEmails', 'bankTransferDetails', 'adminUrl', 'siteUrl']) expect(text).not.toContain(key);
    expect(text).not.toContain('PRIVATE');
  });

  it('returns defaults (empty strings) when nothing is configured', async () => {
    vi.mocked(getSettings).mockResolvedValueOnce({
      ...all,
      inquiryEmail: '',
      whatsappNumber: '',
      messengerPage: '',
    });

    const body = await (await GET(request('/api/settings'))).json();

    expect(body).toEqual({ inquiryEmail: '', whatsappNumber: '', messengerPage: '' });
  });

  it('answers a failing query with a generic 500 and no-store, without the error text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getSettings).mockRejectedValueOnce(new Error('connection to secret-host refused'));

    const response = await GET(request('/api/settings'));
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(text).not.toContain('secret-host');
  });

  it('does not accept writes', async () => {
    const response = await GET(request('/api/settings', { method: 'PUT', body: '{}' }));
    expect(response.status).toBe(405);
  });
});

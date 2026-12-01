import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentSiteSettings, loadSiteSettings, resetSiteSettingsForTests, resolveSiteSettings } from './site-settings';

describe('resolveSiteSettings', () => {
  const env = {
    VITE_INQUIRY_EMAIL: ' env@example.com ',
    VITE_WHATSAPP_NUMBER: '+976 9911 2233',
    VITE_MESSENGER_PAGE: ' env.page ',
  };

  it('prefers a non-empty remote value', () => {
    expect(
      resolveSiteSettings({ inquiryEmail: 'remote@example.com', whatsappNumber: '97611112222', messengerPage: 'remote.page' }, env),
    ).toEqual({ inquiryEmail: 'remote@example.com', whatsappNumber: '97611112222', messengerPage: 'remote.page' });
  });

  it('falls back to the VITE_* value, cleaned as before, when the remote value is empty', () => {
    expect(resolveSiteSettings({ inquiryEmail: '', whatsappNumber: '', messengerPage: '' }, env)).toEqual({
      inquiryEmail: 'env@example.com',
      whatsappNumber: '97699112233',
      messengerPage: 'env.page',
    });
  });

  it('falls back to the VITE_* value when nothing has loaded', () => {
    expect(resolveSiteSettings(null, env)).toEqual({
      inquiryEmail: 'env@example.com',
      whatsappNumber: '97699112233',
      messengerPage: 'env.page',
    });
  });

  it('mixes sources per key', () => {
    expect(resolveSiteSettings({ whatsappNumber: '97611112222' }, { VITE_INQUIRY_EMAIL: 'env@example.com' })).toEqual({
      inquiryEmail: 'env@example.com',
      whatsappNumber: '97611112222',
      messengerPage: undefined,
    });
  });

  it('returns undefined when neither source has a value', () => {
    expect(resolveSiteSettings({ inquiryEmail: '  ' }, { VITE_WHATSAPP_NUMBER: 'abc' })).toEqual({
      inquiryEmail: undefined,
      whatsappNumber: undefined,
      messengerPage: undefined,
    });
  });
});

describe('loadSiteSettings', () => {
  beforeEach(() => {
    resetSiteSettingsForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const okResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it('fetches /api/settings once, however many times it is called', async () => {
    const fetchMock = vi.fn(async () => okResponse({ inquiryEmail: 'a@example.com', whatsappNumber: '', messengerPage: '' }));
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([loadSiteSettings(), loadSiteSettings()]);
    await loadSiteSettings();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/settings', expect.anything());
  });

  it('replaces the snapshot with the remote values once they arrive', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => okResponse({ whatsappNumber: '97611112222', ignored: 'x', inquiryEmail: 5 })));
    const before = currentSiteSettings();

    await loadSiteSettings();

    expect(currentSiteSettings()).not.toBe(before);
    expect(currentSiteSettings().whatsappNumber).toBe('97611112222');
    expect(currentSiteSettings()).not.toHaveProperty('ignored');
  });

  it('keeps the same snapshot object while nothing changes, and after a failed fetch', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500 })));
    const before = currentSiteSettings();

    await loadSiteSettings();

    expect(currentSiteSettings()).toBe(before);
  });

  it('swallows a network error and does not retry', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadSiteSettings()).resolves.toBeUndefined();
    await expect(loadSiteSettings()).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('swallows a non-2xx answer and a body that is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500 })));
    await expect(loadSiteSettings()).resolves.toBeUndefined();

    resetSiteSettingsForTests();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { status: 200 })));
    await expect(loadSiteSettings()).resolves.toBeUndefined();
  });
});

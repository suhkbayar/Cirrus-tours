import type { SiteSettings } from '@cirrus/db/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', () => {
  class BookingInputError extends Error {
    readonly code = 'BOOKING_INVALID';
    constructor(readonly fields: Record<string, string>) {
      super('Booking input is invalid.');
    }
  }
  return {
    pingDb: vi.fn(),
    createBooking: vi.fn(),
    getSettings: vi.fn(),
    consumeRateLimit: vi.fn(),
    deleteExpiredRateLimits: vi.fn(),
    BookingInputError,
  };
});

// Keep the real layout, escaping and afterResponse. Stub only the provider call.
vi.mock('@cirrus/email', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/email')>()),
  sendEmail: vi.fn(),
}));

import { BookingInputError, consumeRateLimit, createBooking, getSettings } from '@cirrus/db';
import { sendEmail } from '@cirrus/email';
import { GET, POST } from '../app.js';

type ErrorBody = { error: { code: string; message: string; fields?: Record<string, string> } };

const EMAIL = 'someone.private@example.com';
const PHONE = '+976 9911 2233';
const DEPARTURE_ID = '6f1c2a54-3b0e-4d57-9a53-0d1f1f0b7c11';
const NOTIFY = ['ops@cirrus.test', 'owner@cirrus.test'];

const siteSettings: SiteSettings = {
  inquiryEmail: '',
  whatsappNumber: '',
  messengerPage: '',
  notifyEmails: NOTIFY,
  bankTransferDetails: '',
  adminUrl: 'https://admin.cirrus.test',
  siteUrl: '',
};

/** A loosely typed request body, so tests can break any field on purpose. */
type Body = Record<string, unknown> & { contact: Record<string, unknown> };

/** An inbound request that passes validation. */
function validBody(): Body {
  return {
    direction: 'inbound',
    tourSlug: 'gobi-desert-odyssey',
    departureId: DEPARTURE_ID,
    dateFrom: '2099-07-01',
    dateTo: '2099-07-10',
    datesFlexible: false,
    adults: 2,
    children: 1,
    interests: ['Horse riding', 'Photography'],
    dietary: ['Vegetarian', 'Nut allergy'],
    notes: 'We love horses.',
    gift: false,
    contact: { name: 'Test Customer', email: EMAIL, phone: PHONE },
    preferredChannel: 'whatsapp',
    gear: [{ id: 'headlamp', quantity: 2 }],
  };
}

function outboundBody(): Body {
  return { ...without(validBody(), 'tourSlug', 'departureId'), direction: 'outbound', destination: 'Kyrgyzstan' };
}

function without(body: Body, ...keys: string[]): Body {
  return Object.fromEntries(Object.entries(body).filter(([key]) => !keys.includes(key))) as Body;
}

function send(body: unknown, init: { contentType?: string; raw?: string } = {}) {
  return POST(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      headers: { 'content-type': init.contentType ?? 'application/json' },
      body: init.raw ?? JSON.stringify(body),
    }),
  );
}

async function errorOf(response: Response) {
  return ((await response.json()) as ErrorBody).error;
}

function mockCreate() {
  vi.mocked(createBooking).mockResolvedValue({ code: 'BK-ABCD2345' } as Awaited<ReturnType<typeof createBooking>>);
  vi.mocked(getSettings).mockResolvedValue(siteSettings);
  vi.mocked(sendEmail).mockResolvedValue({ id: 'test' });
}

beforeEach(() => {
  // Under the limit by default. The rate-limit tests below override this.
  vi.mocked(consumeRateLimit).mockResolvedValue({ count: 1, retryAfterSeconds: 600 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.mocked(consumeRateLimit).mockReset();
  vi.mocked(createBooking).mockReset();
  vi.mocked(getSettings).mockReset();
  vi.mocked(sendEmail).mockReset();
});

describe('POST /api/bookings: success', () => {
  it('creates the booking and returns only the reference and status', async () => {
    mockCreate();

    const response = await send(validBody());
    const text = await response.text();

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(text)).toEqual({ reference: 'BK-ABCD2345', status: 'new' });
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('9911');
    expect(createBooking).toHaveBeenCalledTimes(1);
    expect(createBooking).toHaveBeenCalledWith({
      direction: 'inbound',
      tourSlug: 'gobi-desert-odyssey',
      departureId: DEPARTURE_ID,
      dateFrom: '2099-07-01',
      dateTo: '2099-07-10',
      datesFlexible: false,
      adults: 2,
      children: 1,
      interests: ['Horse riding', 'Photography'],
      dietary: ['Vegetarian', 'Nut allergy'],
      notes: 'We love horses.',
      gift: false,
      contact: { name: 'Test Customer', email: EMAIL, phone: PHONE },
      preferredChannel: 'whatsapp',
      gear: [{ id: 'headlamp', quantity: 2 }],
    });
  });

  it('strips unknown keys, including a name or price sent with gear', async () => {
    mockCreate();
    const body = {
      ...validBody(),
      status: 'confirmed',
      tourName: 'Free tour',
      code: 'BK-HACKED00',
      gear: [{ id: 'headlamp', quantity: 2, name: 'Free headlamp', unitPriceCents: 1 }],
    };

    const response = await send(body);

    expect(response.status).toBe(201);
    const arg = vi.mocked(createBooking).mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(arg).not.toHaveProperty('status');
    expect(arg).not.toHaveProperty('tourName');
    expect(arg).not.toHaveProperty('code');
    expect(arg.gear).toEqual([{ id: 'headlamp', quantity: 2 }]);
  });

  it('trims the contact fields and the destination', async () => {
    mockCreate();
    const body = { ...outboundBody(), destination: '  Kyrgyzstan  ', contact: { name: '  Ana  ', email: '  ana@example.com ', phone: ' 99112233 ' } };

    const response = await send(body);

    expect(response.status).toBe(201);
    const arg = vi.mocked(createBooking).mock.calls[0][0];
    expect(arg.contact).toEqual({ name: 'Ana', email: 'ana@example.com', phone: '99112233' });
    expect(arg.destination).toBe('Kyrgyzstan');
  });

  it('drops the destination for an inbound trip', async () => {
    mockCreate();

    const response = await send({ ...validBody(), destination: 'Kyrgyzstan' });

    expect(response.status).toBe(201);
    expect(vi.mocked(createBooking).mock.calls[0][0]).not.toHaveProperty('destination');
  });

  it('accepts an outbound trip without a tour', async () => {
    mockCreate();

    const response = await send(outboundBody());

    expect(response.status).toBe(201);
    expect(vi.mocked(createBooking).mock.calls[0][0].direction).toBe('outbound');
  });

  it('accepts flexible dates with no date at all, an email contact without a phone, and defaults', async () => {
    mockCreate();
    const body = { direction: 'inbound', datesFlexible: true, adults: 1, dietary: ['None'], contact: { name: 'Ana', email: 'ana@example.com' } };

    const response = await send(body);

    expect(response.status).toBe(201);
    expect(createBooking).toHaveBeenCalledWith({
      direction: 'inbound',
      datesFlexible: true,
      adults: 1,
      children: 0,
      interests: [],
      dietary: ['None'],
      notes: '',
      gift: false,
      contact: { name: 'Ana', email: 'ana@example.com' },
      preferredChannel: 'email',
      gear: [],
    });
  });

  it('keeps trimmed dietary text only when Other is chosen', async () => {
    mockCreate();

    await send({ ...validBody(), dietary: ['Halal', 'Other'], dietaryOther: '  No shellfish  ' });
    await send({ ...validBody(), dietary: ['Halal'], dietaryOther: 'Ignored without Other' });

    const [withOther, withoutOther] = vi.mocked(createBooking).mock.calls.map(([booking]) => booking);
    expect(withOther.dietary).toEqual(['Halal', 'Other']);
    expect(withOther.dietaryOther).toBe('No shellfish');
    expect(withoutOther.dietary).toEqual(['Halal']);
    expect(withoutOther).not.toHaveProperty('dietaryOther');
  });

  it('treats an empty phone as no phone', async () => {
    mockCreate();
    const body = { ...validBody(), preferredChannel: 'email', contact: { name: 'Ana', email: 'ana@example.com', phone: '' } };

    const response = await send(body);

    expect(response.status).toBe(201);
    expect(vi.mocked(createBooking).mock.calls[0][0].contact.phone).toBeUndefined();
  });
});

describe('POST /api/bookings: emails', () => {
  it('sends the traveller acknowledgement and the staff notification', async () => {
    mockCreate();

    const response = await send(validBody());
    const text = await response.text();

    expect(response.status).toBe(201);
    expect(JSON.parse(text)).toEqual({ reference: 'BK-ABCD2345', status: 'new' });
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('9911');
    expect(sendEmail).toHaveBeenCalledTimes(2);

    const [traveller, staff] = vi.mocked(sendEmail).mock.calls.map(([options]) => options);
    expect(traveller.to).toBe(EMAIL);
    expect(traveller.replyTo).toBe('ops@cirrus.test');
    expect(traveller.subject).toBe("We've received your trip request BK-ABCD2345");
    expect(traveller.html).toContain('gobi-desert-odyssey');
    expect(staff.to).toEqual(NOTIFY);
    expect(staff.subject).toBe('New trip request BK-ABCD2345 · gobi-desert-odyssey · 3 travellers');
    expect(staff.html).toContain('href="https://admin.cirrus.test/bookings?code=BK-ABCD2345"');
  });

  it('sends only the traveller email when notifyEmails is empty', async () => {
    mockCreate();
    vi.mocked(getSettings).mockResolvedValue({ ...siteSettings, notifyEmails: [] });

    const response = await send(validBody());

    expect(response.status).toBe(201);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].to).toBe(EMAIL);
  });

  it('still returns 201 and logs only the code when a send fails', async () => {
    mockCreate();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(sendEmail).mockResolvedValueOnce({ id: 'ok' }).mockRejectedValueOnce(new Error(`provider rejected ${EMAIL}`));

    const response = await send(validBody());

    expect(response.status).toBe(201);
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('booking email failed code=BK-ABCD2345');
    expect(JSON.stringify(error.mock.calls)).not.toContain(EMAIL);
    expect(JSON.stringify(error.mock.calls)).not.toContain('provider rejected');
  });

  it('still returns 201 when settings cannot be read, and sends nothing', async () => {
    mockCreate();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getSettings).mockRejectedValue(new Error(`db down, params: ${EMAIL}`));

    const response = await send(validBody());

    expect(response.status).toBe(201);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('booking email failed code=BK-ABCD2345');
    expect(JSON.stringify(error.mock.calls)).not.toContain(EMAIL);
  });

  it('sends nothing for a validation error or a failed createBooking', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockCreate();
    await send({ ...validBody(), adults: 0 });
    vi.mocked(createBooking).mockRejectedValueOnce(new Error('insert failed'));
    await send(validBody());

    expect(getSettings).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe('POST /api/bookings: without RESEND_API_KEY', () => {
  it('still succeeds and logs two [email:dev] lines', async () => {
    mockCreate();
    vi.stubEnv('RESEND_API_KEY', '');
    const realEmail = await vi.importActual<typeof import('@cirrus/email')>('@cirrus/email');
    vi.mocked(sendEmail).mockImplementation(realEmail.sendEmail);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    const response = await send(validBody());

    expect(response.status).toBe(201);
    const lines = log.mock.calls.map(([line]) => String(line)).filter((line) => line.startsWith('[email:dev]'));
    expect(lines).toEqual([
      `[email:dev] subject="We've received your trip request BK-ABCD2345" to=1 recipients`,
      '[email:dev] subject="New trip request BK-ABCD2345 · gobi-desert-odyssey · 3 travellers" to=2 recipients',
    ]);
    expect(lines.join('\n')).not.toContain(EMAIL);
  });
});

describe('POST /api/bookings: validation', () => {
  const rejected: Array<[string, (body: Body) => Body, string]> = [
    ['an unknown direction', (b) => ({ ...b, direction: 'sideways' }), 'direction'],
    ['a missing direction', (b) => ({ ...b, direction: undefined }), 'direction'],
    ['an empty name', (b) => ({ ...b, contact: { ...b.contact, name: '   ' } }), 'contact.name'],
    ['a name over 120 characters', (b) => ({ ...b, contact: { ...b.contact, name: 'n'.repeat(121) } }), 'contact.name'],
    ['a bad email', (b) => ({ ...b, contact: { ...b.contact, email: 'not-an-email' } }), 'contact.email'],
    ['an email over 254 characters', (b) => ({ ...b, contact: { ...b.contact, email: `${'a'.repeat(250)}@example.com` } }), 'contact.email'],
    ['a phone with letters', (b) => ({ ...b, contact: { ...b.contact, phone: 'call me' } }), 'contact.phone'],
    ['a phone under 5 characters', (b) => ({ ...b, contact: { ...b.contact, phone: '1234' } }), 'contact.phone'],
    ['a phone over 40 characters', (b) => ({ ...b, contact: { ...b.contact, phone: '9'.repeat(41) } }), 'contact.phone'],
    ['whatsapp without a phone', (b) => ({ ...b, preferredChannel: 'whatsapp', contact: { name: 'Ana', email: 'ana@example.com' } }), 'contact.phone'],
    ['phone contact with an empty phone', (b) => ({ ...b, preferredChannel: 'phone', contact: { name: 'Ana', email: 'ana@example.com', phone: '' } }), 'contact.phone'],
    ['an unknown channel', (b) => ({ ...b, preferredChannel: 'pigeon' }), 'preferredChannel'],
    ['zero adults', (b) => ({ ...b, adults: 0 }), 'adults'],
    ['51 adults', (b) => ({ ...b, adults: 51 }), 'adults'],
    ['a fractional adults count', (b) => ({ ...b, adults: 1.5 }), 'adults'],
    ['adults as a string', (b) => ({ ...b, adults: '2' }), 'adults'],
    ['negative children', (b) => ({ ...b, children: -1 }), 'children'],
    ['51 children', (b) => ({ ...b, children: 51 }), 'children'],
    ['notes over 2000 characters', (b) => ({ ...b, notes: 'n'.repeat(2001) }), 'notes'],
    ['an unknown interest', (b) => ({ ...b, interests: ['Skydiving'] }), 'interests.0'],
    ['a repeated interest', (b) => ({ ...b, interests: ['Hiking', 'Hiking'] }), 'interests'],
    ['more than 10 interests', (b) => ({ ...b, interests: Array.from({ length: 11 }, () => 'Hiking') }), 'interests'],
    ['no dietary answer', (b) => without(b, 'dietary'), 'dietary'],
    ['an empty dietary list', (b) => ({ ...b, dietary: [] }), 'dietary'],
    ['an unknown dietary option', (b) => ({ ...b, dietary: ['Paleo'] }), 'dietary.0'],
    ['a repeated dietary option', (b) => ({ ...b, dietary: ['Vegan', 'Vegan'] }), 'dietary'],
    ['None with another dietary option', (b) => ({ ...b, dietary: ['None', 'Vegan'] }), 'dietary'],
    ['Other without dietary text', (b) => ({ ...b, dietary: ['Other'], dietaryOther: '   ' }), 'dietaryOther'],
    ['dietary text over 500 characters', (b) => ({ ...b, dietary: ['Other'], dietaryOther: 'd'.repeat(501) }), 'dietaryOther'],
    ['a repeated gear id', (b) => ({ ...b, gear: [{ id: 'tent', quantity: 1 }, { id: 'tent', quantity: 2 }] }), 'gear.1'],
    ['gear quantity 0', (b) => ({ ...b, gear: [{ id: 'tent', quantity: 0 }] }), 'gear.0.quantity'],
    ['gear quantity 21', (b) => ({ ...b, gear: [{ id: 'tent', quantity: 21 }] }), 'gear.0.quantity'],
    ['an empty gear id', (b) => ({ ...b, gear: [{ id: '', quantity: 1 }] }), 'gear.0.id'],
    ['more than 30 gear lines', (b) => ({ ...b, gear: Array.from({ length: 31 }, (_, i) => ({ id: `g${i}`, quantity: 1 })) }), 'gear'],
    ['a departure id that is not a uuid', (b) => ({ ...b, departureId: 'nope' }), 'departureId'],
    ['a departure without a tour', (b) => without(b, 'tourSlug'), 'departureId'],
    ['a start date that is not a real date', (b) => ({ ...b, dateFrom: '2099-02-31' }), 'dateFrom'],
    ['a start date in another format', (b) => ({ ...b, dateFrom: '01/07/2099' }), 'dateFrom'],
    ['a start date in the past', (b) => ({ ...b, dateFrom: '2020-01-01', dateTo: '2099-07-10' }), 'dateFrom'],
    ['an end date before the start date', (b) => ({ ...b, dateTo: '2099-06-30' }), 'dateTo'],
    ['an end date that is not a real date', (b) => ({ ...b, dateTo: '2099-13-01' }), 'dateTo'],
    ['an end date without a start date', (b) => ({ ...without(b, 'dateFrom'), datesFlexible: true }), 'dateTo'],
    ['fixed dates without a start date', (b) => without(b, 'dateFrom', 'dateTo'), 'dateFrom'],
    ['an outbound trip without a destination', () => without(outboundBody(), 'destination'), 'destination'],
    ['an outbound trip with a blank destination', () => ({ ...outboundBody(), destination: '   ' }), 'destination'],
    ['a destination over 200 characters', () => ({ ...outboundBody(), destination: 'd'.repeat(201) }), 'destination'],
    ['an outbound trip with a tour', () => ({ ...outboundBody(), tourSlug: 'gobi-desert-odyssey' }), 'tourSlug'],
    ['an outbound trip with a departure', () => ({ ...outboundBody(), tourSlug: 'x', departureId: DEPARTURE_ID }), 'departureId'],
    ['a tour slug over 100 characters', (b) => ({ ...b, tourSlug: 's'.repeat(101) }), 'tourSlug'],
  ];

  it.each(rejected)('rejects %s with 422 and never creates a booking', async (_name, mutate, field) => {
    mockCreate();

    const response = await send(mutate(validBody()));
    const error = await errorOf(response);

    expect(response.status).toBe(422);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(error.fields ?? {})).toContain(field);
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('rejects a body that is not an object', async () => {
    const response = await send([]);
    expect(response.status).toBe(422);
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('does not echo submitted values back in the error', async () => {
    const body = { ...validBody(), adults: 0, contact: { name: 'Secret Name', email: EMAIL, phone: PHONE } };

    const response = await send(body);
    const text = await response.text();

    expect(response.status).toBe(422);
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('Secret Name');
    expect(text).not.toContain('9911');
  });
});

describe('POST /api/bookings: start date', () => {
  it('uses the date in Asia/Ulaanbaatar, not UTC', async () => {
    mockCreate();
    // 17:00 UTC on 2030-01-01 is 01:00 on 2030-01-02 in Ulaanbaatar (UTC+8).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-01-01T17:00:00Z'));
    const body = (dateFrom: string) => ({ ...outboundBody(), dateFrom, dateTo: '2030-02-01' });

    const yesterday = await send(body('2030-01-01'));
    expect(yesterday.status).toBe(422);
    expect(Object.keys((await errorOf(yesterday)).fields ?? {})).toEqual(['dateFrom']);

    const today = await send(body('2030-01-02'));
    expect(today.status).toBe(201);
  });
});

describe('POST /api/bookings: error mapping and transport', () => {
  it('maps a BookingInputError to a 422 BOOKING_INVALID with its fields', async () => {
    vi.mocked(createBooking).mockRejectedValueOnce(
      new BookingInputError({ tourSlug: 'This tour is not available.', 'gear.0': 'This item is no longer available.' }),
    );

    const response = await send(validBody());
    const text = await response.text();
    const error = (JSON.parse(text) as ErrorBody).error;

    expect(response.status).toBe(422);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(error.code).toBe('BOOKING_INVALID');
    expect(error.fields).toEqual({
      tourSlug: 'This tour is not available.',
      'gear.0': 'This item is no longer available.',
    });
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('gobi-desert-odyssey');
  });

  it('returns 415 for a non-JSON content type', async () => {
    const response = await send(null, { contentType: 'text/plain', raw: 'hello' });
    expect(response.status).toBe(415);
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('returns 400 for invalid JSON', async () => {
    const response = await send(null, { raw: '{"direction":' });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe('INVALID_JSON');
  });

  it('returns 413 for a body over 32 KB', async () => {
    const response = await send({ ...validBody(), notes: 'n'.repeat(40_000) });
    expect(response.status).toBe(413);
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('returns a generic 500 when createBooking fails, without error text or contact details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(createBooking).mockRejectedValueOnce(new Error(`Failed query: insert ... params: ${EMAIL}, ${PHONE}`));

    const response = await send(validBody());
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(text).error.code).toBe('INTERNAL_ERROR');
    expect(text).not.toContain('Failed query');
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('9911');
  });

  it('answers GET /api/bookings with 405 and Allow: POST', async () => {
    const response = await GET(new Request('http://localhost/api/bookings'));

    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
    expect(createBooking).not.toHaveBeenCalled();
  });
});

/** Like `send`, but from a given client address. */
function sendFrom(ip: string, body: unknown) {
  return POST(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  );
}

describe('POST /api/bookings: rate limit', () => {
  it('counts under the bookings bucket with a hashed key that holds no raw address', async () => {
    vi.stubEnv('RATE_LIMIT_SALT', 'test-salt');
    mockCreate();

    await sendFrom('198.51.100.23, 10.0.0.1', validBody());

    expect(consumeRateLimit).toHaveBeenCalledTimes(1);
    const arg = vi.mocked(consumeRateLimit).mock.calls[0][0];
    expect(arg.windowSeconds).toBe(600);
    expect(arg.key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(arg)).not.toContain('198.51.100.23');
  });

  it('returns 429 RATE_LIMITED with Retry-After when over the limit, and stores nothing', async () => {
    mockCreate();
    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 6, retryAfterSeconds: 245 });

    const response = await sendFrom('198.51.100.23', validBody());
    const error = await errorOf(response);

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('245');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(error.code).toBe('RATE_LIMITED');
    expect(createBooking).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('lets five requests from one address through and refuses the sixth', async () => {
    mockCreate();
    const counts = new Map<string, number>();
    vi.mocked(consumeRateLimit).mockImplementation(async ({ key }) => {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { count, retryAfterSeconds: 600 };
    });

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await sendFrom('198.51.100.23', validBody())).status);

    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
    expect(createBooking).toHaveBeenCalledTimes(5);
  });

  it('counts a request with an invalid body, because the limiter runs before validation', async () => {
    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 6, retryAfterSeconds: 60 });
    expect((await sendFrom('198.51.100.23', { not: 'a booking' })).status).toBe(429);

    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 1, retryAfterSeconds: 60 });
    expect((await sendFrom('198.51.100.23', { not: 'a booking' })).status).toBe(422);
    expect(consumeRateLimit).toHaveBeenCalledTimes(2);
  });
});

describe('POST /api/bookings: honeypot', () => {
  it('answers a filled website field with a normal 201 and stores and emails nothing', async () => {
    mockCreate();

    const response = await send({ ...validBody(), website: 'https://spam.example' });
    const text = await response.text();

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = JSON.parse(text) as { reference: string; status: string };
    expect(body.status).toBe('new');
    expect(body.reference).toMatch(/^BK-[A-HJ-NP-Z2-9]{8}$/);
    expect(body.reference).not.toBe('BK-ABCD2345');
    expect(Object.keys(body).sort()).toEqual(['reference', 'status']);
    expect(text).not.toContain(EMAIL);
    expect(createBooking).not.toHaveBeenCalled();
    expect(getSettings).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('works for an outbound request too', async () => {
    mockCreate();

    const response = await send({ ...outboundBody(), website: 'x' });

    expect(response.status).toBe(201);
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('still counts the bot against the rate limit', async () => {
    await send({ ...validBody(), website: 'x' });
    expect(consumeRateLimit).toHaveBeenCalledTimes(1);
  });

  it('still rejects a bot body that fails validation', async () => {
    const response = await send({ ...validBody(), adults: 0, website: 'x' });
    expect(response.status).toBe(422);
  });

  it.each(['', '   '])('treats a blank website field (%j) as a real request', async (website) => {
    mockCreate();

    const response = await send({ ...validBody(), website });

    expect(response.status).toBe(201);
    expect(createBooking).toHaveBeenCalledTimes(1);
  });

  it('never passes the website field on to createBooking', async () => {
    mockCreate();

    await send({ ...validBody(), website: '' });

    expect(vi.mocked(createBooking).mock.calls[0][0]).not.toHaveProperty('website');
  });

  it('rejects an oversized website value', async () => {
    const response = await send({ ...validBody(), website: 'x'.repeat(501) });
    expect(response.status).toBe(422);
  });
});

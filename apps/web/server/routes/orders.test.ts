import type { GearItemDTO, SiteSettings } from '@cirrus/db/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', () => ({
  pingDb: vi.fn(),
  getGearByIds: vi.fn(),
  createOrder: vi.fn(),
  getSettings: vi.fn(),
  consumeRateLimit: vi.fn(),
  deleteExpiredRateLimits: vi.fn(),
}));

// Keep the real layout, escaping and afterResponse. Stub only the provider call.
vi.mock('@cirrus/email', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cirrus/email')>()),
  sendEmail: vi.fn(),
}));

import { consumeRateLimit, createOrder, getGearByIds, getSettings } from '@cirrus/db';
import { sendEmail } from '@cirrus/email';
import { GET, POST } from '../app.js';

type ErrorBody = { error: { code: string; message: string; fields?: Record<string, string> } };

const headlamp = { id: 'headlamp', name: 'Headlamp (DB)', priceCents: 500, active: true } as unknown as GearItemDTO;
const tent = { id: 'tent', name: 'Tent (DB)', priceCents: 1250, active: true } as unknown as GearItemDTO;

const EMAIL = 'someone.private@example.com';
const PHONE = '+976 9911 2233';

/** A loosely typed request body, so tests can break any field on purpose. */
type Body = {
  items: Array<Record<string, unknown>>;
  contact: Record<string, unknown>;
  delivery: Record<string, unknown>;
  payment: string;
  notes?: string;
  expectedTotalCents?: number;
  [key: string]: unknown;
};

/** A request that passes validation and prices to 2 x 500 + 1250 = 2250. */
function validBody(): Body {
  return {
    items: [
      { id: 'headlamp', quantity: 2 },
      { id: 'tent', quantity: 1 },
    ],
    contact: { name: 'Test Customer', email: EMAIL, phone: PHONE },
    delivery: { method: 'pickup' },
    payment: 'card',
    notes: 'Please call first.',
    expectedTotalCents: 2250,
  };
}

function send(body: unknown, init: { contentType?: string; raw?: string } = {}) {
  return POST(
    new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'content-type': init.contentType ?? 'application/json' },
      body: init.raw ?? JSON.stringify(body),
    }),
  );
}

async function errorOf(response: Response) {
  return ((await response.json()) as ErrorBody).error;
}

const NOTIFY = ['ops@cirrus.test', 'owner@cirrus.test'];

const siteSettings: SiteSettings = {
  inquiryEmail: '',
  whatsappNumber: '',
  messengerPage: '',
  notifyEmails: NOTIFY,
  bankTransferDetails: 'Khan Bank\nAccount 5000 1234',
  adminUrl: 'https://admin.cirrus.test',
  siteUrl: '',
};

function mockCatalog(rows: GearItemDTO[] = [headlamp, tent]) {
  vi.mocked(getGearByIds).mockResolvedValue(rows);
  vi.mocked(createOrder).mockResolvedValue({ code: 'CT-ABCD2345' } as Awaited<ReturnType<typeof createOrder>>);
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
  vi.mocked(getGearByIds).mockReset();
  vi.mocked(createOrder).mockReset();
  vi.mocked(getSettings).mockReset();
  vi.mocked(sendEmail).mockReset();
});

describe('POST /api/orders: success', () => {
  it('creates the order with database names and prices and returns only the code', async () => {
    mockCatalog();

    const response = await send(validBody());
    const text = await response.text();

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(text)).toEqual({ orderId: 'CT-ABCD2345', status: 'pending_payment' });
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('9911');
    expect(getGearByIds).toHaveBeenCalledWith(['headlamp', 'tent']);
    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(createOrder).toHaveBeenCalledWith({
      contact: { name: 'Test Customer', email: EMAIL, phone: PHONE },
      delivery: { method: 'pickup' },
      payment: 'card',
      notes: 'Please call first.',
      items: [
        { gearId: 'headlamp', name: 'Headlamp (DB)', unitPriceCents: 500, quantity: 2 },
        { gearId: 'tent', name: 'Tent (DB)', unitPriceCents: 1250, quantity: 1 },
      ],
    });
  });

  it('accepts hotel delivery with an address and a future date', async () => {
    mockCatalog();
    const body = { ...validBody(), delivery: { method: 'hotel', address: '  Hotel Mongolia, room 12 ', date: '2099-06-15' } };

    const response = await send(body);

    expect(response.status).toBe(201);
    expect(vi.mocked(createOrder).mock.calls[0][0].delivery).toEqual({
      method: 'hotel',
      address: 'Hotel Mongolia, room 12',
      date: '2099-06-15',
    });
  });

  it('treats missing notes as an empty string and strips unknown keys', async () => {
    mockCatalog();
    const body = { ...validBody(), totalCents: 1, extra: true };
    delete body.notes;

    const response = await send(body);

    expect(response.status).toBe(201);
    const call = vi.mocked(createOrder).mock.calls[0][0];
    expect(call.notes).toBe('');
    expect(call).not.toHaveProperty('totalCents');
    expect(call).not.toHaveProperty('extra');
  });

  it('trims the contact fields', async () => {
    mockCatalog();
    const body = validBody();
    body.contact = { name: '  Test Customer  ', email: `  ${EMAIL} `, phone: ` ${PHONE} ` };

    await send(body);

    expect(vi.mocked(createOrder).mock.calls[0][0].contact).toEqual({ name: 'Test Customer', email: EMAIL, phone: PHONE });
  });
});

describe('POST /api/orders: emails', () => {
  it('sends the customer confirmation and the staff notification', async () => {
    mockCatalog();

    const response = await send(validBody());
    const text = await response.text();

    expect(response.status).toBe(201);
    expect(JSON.parse(text)).toEqual({ orderId: 'CT-ABCD2345', status: 'pending_payment' });
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('9911');
    expect(sendEmail).toHaveBeenCalledTimes(2);

    const [customer, staff] = vi.mocked(sendEmail).mock.calls.map(([options]) => options);
    expect(customer.to).toBe(EMAIL);
    expect(customer.subject).toBe('Your Cirrus Tours order CT-ABCD2345');
    expect(customer.html).toContain('Test Customer');
    expect(customer.text).toContain('Total: $22.50');
    expect(staff.to).toEqual(NOTIFY);
    expect(staff.subject).toBe('New order CT-ABCD2345 · $22.50');
    expect(staff.html).toContain('href="https://admin.cirrus.test/orders?code=CT-ABCD2345"');
  });

  it('uses the database names and prices in the emails', async () => {
    mockCatalog();
    const body = validBody();
    body.items[0].name = 'Free headlamp';

    await send(body);

    const customer = vi.mocked(sendEmail).mock.calls[0][0];
    expect(customer.html).toContain('Headlamp (DB)');
    expect(customer.html).not.toContain('Free headlamp');
  });

  it('sends only the customer email when notifyEmails is empty', async () => {
    mockCatalog();
    vi.mocked(getSettings).mockResolvedValue({ ...siteSettings, notifyEmails: [] });

    const response = await send(validBody());

    expect(response.status).toBe(201);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].to).toBe(EMAIL);
  });

  it('still returns 201 and logs only the code when a send fails', async () => {
    mockCatalog();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(sendEmail).mockRejectedValue(new Error(`provider said no to ${EMAIL}`));

    const response = await send(validBody());

    expect(response.status).toBe(201);
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith('order email failed code=CT-ABCD2345');
    const logged = JSON.stringify(error.mock.calls);
    expect(logged).not.toContain(EMAIL);
    expect(logged).not.toContain('provider said no');
  });

  it('still returns 201 when only the staff email fails', async () => {
    mockCatalog();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(sendEmail).mockResolvedValueOnce({ id: 'ok' }).mockRejectedValueOnce(new Error('boom'));

    const response = await send(validBody());

    expect(response.status).toBe(201);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('order email failed code=CT-ABCD2345');
  });

  it('still returns 201 when the settings cannot be read, and sends nothing', async () => {
    mockCatalog();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getSettings).mockRejectedValue(new Error(`db down, params: ${EMAIL}`));

    const response = await send(validBody());

    expect(response.status).toBe(201);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('order email failed code=CT-ABCD2345');
    expect(JSON.stringify(error.mock.calls)).not.toContain(EMAIL);
  });

  it('sends nothing for a failed validation, a price change or a failed createOrder', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockCatalog();
    await send({ ...validBody(), payment: 'bitcoin' });
    await send({ ...validBody(), expectedTotalCents: 1 });
    vi.mocked(createOrder).mockRejectedValueOnce(new Error('insert failed'));
    await send(validBody());

    expect(getSettings).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe('POST /api/orders: without RESEND_API_KEY', () => {
  it('still succeeds and logs two [email:dev] lines', async () => {
    mockCatalog();
    vi.stubEnv('RESEND_API_KEY', '');
    const realEmail = await vi.importActual<typeof import('@cirrus/email')>('@cirrus/email');
    vi.mocked(sendEmail).mockImplementation(realEmail.sendEmail);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    const response = await send(validBody());

    expect(response.status).toBe(201);
    const lines = log.mock.calls.map(([line]) => String(line)).filter((line) => line.startsWith('[email:dev]'));
    expect(lines).toEqual([
      '[email:dev] subject="Your Cirrus Tours order CT-ABCD2345" to=1 recipients',
      '[email:dev] subject="New order CT-ABCD2345 · $22.50" to=2 recipients',
    ]);
    expect(lines.join('\n')).not.toContain(EMAIL);
  });
});

describe('POST /api/orders: validation', () => {
  const cases: Array<[string, string, (body: Body) => void]> = [
    ['empty items', 'items', (b) => (b.items = [])],
    ['31 items', 'items', (b) => (b.items = Array.from({ length: 31 }, (_, i) => ({ id: `gear-${i}`, quantity: 1 })))],
    ['duplicate ids', 'items.1', (b) => (b.items = [{ id: 'tent', quantity: 1 }, { id: 'tent', quantity: 2 }])],
    ['empty item id', 'items.0.id', (b) => (b.items[0].id = '')],
    ['item id over 100 characters', 'items.0.id', (b) => (b.items[0].id = 'x'.repeat(101))],
    ['quantity 0', 'items.0.quantity', (b) => (b.items[0].quantity = 0)],
    ['quantity 21', 'items.0.quantity', (b) => (b.items[0].quantity = 21)],
    ['quantity 1.5', 'items.0.quantity', (b) => (b.items[0].quantity = 1.5)],
    ['quantity as a string', 'items.0.quantity', (b) => (b.items[0].quantity = '2')],
    ['blank name', 'contact.name', (b) => (b.contact.name = '   ')],
    ['name over 120 characters', 'contact.name', (b) => (b.contact.name = 'n'.repeat(121))],
    ['bad email', 'contact.email', (b) => (b.contact.email = 'not-an-email')],
    ['email over 254 characters', 'contact.email', (b) => (b.contact.email = `${'a'.repeat(250)}@example.com`)],
    ['phone with letters', 'contact.phone', (b) => (b.contact.phone = '+976 call me')],
    ['phone too short', 'contact.phone', (b) => (b.contact.phone = '1234')],
    ['phone too long', 'contact.phone', (b) => (b.contact.phone = '1'.repeat(41))],
    ['unknown delivery method', 'delivery.method', (b) => (b.delivery = { method: 'drone' })],
    ['hotel without an address', 'delivery.address', (b) => (b.delivery = { method: 'hotel', date: '2099-06-15' })],
    ['hotel with a blank address', 'delivery.address', (b) => (b.delivery = { method: 'hotel', address: '  ', date: '2099-06-15' })],
    [
      'hotel address over 300 characters',
      'delivery.address',
      (b) => (b.delivery = { method: 'hotel', address: 'a'.repeat(301), date: '2099-06-15' }),
    ],
    ['hotel without a date', 'delivery.date', (b) => (b.delivery = { method: 'hotel', address: 'Hotel Mongolia' })],
    ['date in the wrong format', 'delivery.date', (b) => (b.delivery = { method: 'hotel', address: 'Hotel', date: '15/06/2099' })],
    ['date that does not exist', 'delivery.date', (b) => (b.delivery = { method: 'hotel', address: 'Hotel', date: '2030-02-31' })],
    ['unknown payment method', 'payment', (b) => (b.payment = 'bitcoin')],
    ['notes over 2000 characters', 'notes', (b) => (b.notes = 'n'.repeat(2001))],
    ['negative expected total', 'expectedTotalCents', (b) => (b.expectedTotalCents = -1)],
    ['fractional expected total', 'expectedTotalCents', (b) => (b.expectedTotalCents = 22.5)],
    ['missing expected total', 'expectedTotalCents', (b) => delete b.expectedTotalCents],
  ];

  it.each(cases)('rejects %s with 422 and touches nothing', async (_name, field, mutate) => {
    mockCatalog();
    const body = validBody();
    mutate(body);

    const response = await send(body);
    const error = await errorOf(response);

    expect(response.status).toBe(422);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.fields).toHaveProperty([field]);
    expect(getGearByIds).not.toHaveBeenCalled();
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('does not repeat submitted values in the error body', async () => {
    mockCatalog();
    const body = validBody();
    body.contact.email = 'secret.person@nowhere';
    body.contact.phone = 'phone-secret-abc';

    const text = await (await send(body)).text();

    expect(text).not.toContain('secret.person');
    expect(text).not.toContain('phone-secret');
  });

  it('rejects a body that is not an object', async () => {
    const response = await send([]);
    expect(response.status).toBe(422);
    expect(createOrder).not.toHaveBeenCalled();
  });
});

describe('POST /api/orders: hotel date', () => {
  const hotel = (date: string) => ({ ...validBody(), delivery: { method: 'hotel', address: 'Hotel Mongolia', date } });

  it('rejects a date in the past', async () => {
    mockCatalog();

    const response = await send(hotel('2020-01-01'));

    expect(response.status).toBe(422);
    expect(Object.keys((await errorOf(response)).fields ?? {})).toEqual(['delivery.date']);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('uses the date in Asia/Ulaanbaatar, not UTC', async () => {
    mockCatalog();
    // 17:00 UTC on 2030-01-01 is 01:00 on 2030-01-02 in Ulaanbaatar (UTC+8).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-01-01T17:00:00Z'));

    const yesterday = await send(hotel('2030-01-01'));
    expect(yesterday.status).toBe(422);
    expect(Object.keys((await errorOf(yesterday)).fields ?? {})).toEqual(['delivery.date']);

    const today = await send(hotel('2030-01-02'));
    expect(today.status).toBe(201);
  });
});

describe('POST /api/orders: items and prices', () => {
  it('rejects an unknown item with ITEM_UNAVAILABLE and creates nothing', async () => {
    mockCatalog([headlamp]);

    const response = await send(validBody());
    const error = await errorOf(response);

    expect(response.status).toBe(422);
    expect(error.code).toBe('ITEM_UNAVAILABLE');
    expect(error.fields).toEqual({ 'items.1': expect.any(String) });
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('rejects an inactive item with ITEM_UNAVAILABLE and creates nothing', async () => {
    mockCatalog([headlamp, { ...tent, active: false }]);

    const response = await send(validBody());
    const error = await errorOf(response);

    expect(response.status).toBe(422);
    expect(error.code).toBe('ITEM_UNAVAILABLE');
    expect(error.fields).toEqual({ 'items.1': expect.any(String) });
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('reports an unavailable item before a price mismatch', async () => {
    mockCatalog([headlamp]);
    const body = { ...validBody(), expectedTotalCents: 1 };

    const response = await send(body);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe('ITEM_UNAVAILABLE');
  });

  it('returns 409 PRICE_CHANGED when the total is off by one cent', async () => {
    mockCatalog();
    const body = { ...validBody(), expectedTotalCents: 2251 };

    const response = await send(body);
    const error = await errorOf(response);

    expect(response.status).toBe(409);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(error.code).toBe('PRICE_CHANGED');
    expect(error.message).toBe('Some prices have changed. Please review your cart.');
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('returns 409 when the quantities were tampered with but the total was not', async () => {
    mockCatalog();
    const body = validBody();
    body.items[0].quantity = 1;

    const response = await send(body);

    expect(response.status).toBe(409);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('never stores a price that came from the browser', async () => {
    mockCatalog();
    const body = validBody();
    body.items[0].unitPriceCents = 1;
    body.items[0].name = 'Free headlamp';

    const response = await send(body);

    expect(response.status).toBe(201);
    expect(vi.mocked(createOrder).mock.calls[0][0].items[0]).toEqual({
      gearId: 'headlamp',
      name: 'Headlamp (DB)',
      unitPriceCents: 500,
      quantity: 2,
    });
  });
});

describe('POST /api/orders: transport and failures', () => {
  it('returns 415 for a non-JSON content type', async () => {
    const response = await send(null, { contentType: 'text/plain', raw: 'hello' });
    expect(response.status).toBe(415);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('returns 400 for invalid JSON', async () => {
    const response = await send(null, { raw: '{"items":' });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe('INVALID_JSON');
  });

  it('returns 413 for a body over 32 KB', async () => {
    const body = { ...validBody(), notes: 'n'.repeat(40_000) };
    const response = await send(body);
    expect(response.status).toBe(413);
    expect(getGearByIds).not.toHaveBeenCalled();
  });

  it('returns a generic 500 when createOrder fails, without error text or contact details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockCatalog();
    vi.mocked(createOrder).mockRejectedValueOnce(new Error(`Failed query: insert ... params: ${EMAIL}, ${PHONE}`));

    const response = await send(validBody());
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(text).error.code).toBe('INTERNAL_ERROR');
    expect(text).not.toContain('Failed query');
    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('9911');
  });

  it('answers GET /api/orders with 405 and Allow: POST', async () => {
    const response = await GET(new Request('http://localhost/api/orders'));
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
  });
});

/** Like `send`, but from a given client address. */
function sendFrom(ip: string, body: unknown) {
  return POST(
    new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  );
}

describe('POST /api/orders: rate limit', () => {
  it('counts under the orders bucket with a hashed key that holds no raw address', async () => {
    vi.stubEnv('RATE_LIMIT_SALT', 'test-salt');
    mockCatalog();

    await sendFrom('198.51.100.23, 10.0.0.1', validBody());

    expect(consumeRateLimit).toHaveBeenCalledTimes(1);
    const arg = vi.mocked(consumeRateLimit).mock.calls[0][0];
    expect(arg.windowSeconds).toBe(600);
    expect(arg.key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(arg)).not.toContain('198.51.100.23');
    expect(JSON.stringify(arg)).not.toContain('10.0.0.1');
  });

  it('returns 429 RATE_LIMITED with Retry-After when over the limit, and creates nothing', async () => {
    mockCatalog();
    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 6, retryAfterSeconds: 321 });

    const response = await sendFrom('198.51.100.23', validBody());
    const error = await errorOf(response);

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('321');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(error.code).toBe('RATE_LIMITED');
    expect(error.message).toBe('Too many requests. Please try again in a few minutes.');
    expect(getGearByIds).not.toHaveBeenCalled();
    expect(createOrder).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('lets five orders from one address through and refuses the sixth', async () => {
    mockCatalog();
    const counts = new Map<string, number>();
    vi.mocked(consumeRateLimit).mockImplementation(async ({ key }) => {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { count, retryAfterSeconds: 600 };
    });

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await sendFrom('198.51.100.23', validBody())).status);
    const otherClient = await sendFrom('198.51.100.99', validBody());

    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
    expect(createOrder).toHaveBeenCalledTimes(6);
    expect(otherClient.status).toBe(201);
  });

  it('counts a request with an invalid body, because the limiter runs before validation', async () => {
    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 6, retryAfterSeconds: 60 });

    const overLimit = await sendFrom('198.51.100.23', { not: 'an order' });
    expect(overLimit.status).toBe(429);

    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 1, retryAfterSeconds: 60 });
    const invalid = await sendFrom('198.51.100.23', { not: 'an order' });
    expect(invalid.status).toBe(422);
    expect(consumeRateLimit).toHaveBeenCalledTimes(2);
  });

  it('lets the order through when the counter cannot be reached', async () => {
    mockCatalog();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(consumeRateLimit).mockRejectedValue(new Error('database down'));

    const response = await sendFrom('198.51.100.23', validBody());

    expect(response.status).toBe(201);
    expect(createOrder).toHaveBeenCalledTimes(1);
  });
});

describe('POST /api/orders: honeypot', () => {
  it('answers a filled website field with a normal 201 and stores, looks up and emails nothing', async () => {
    mockCatalog();

    const response = await send({ ...validBody(), website: 'https://spam.example' });
    const text = await response.text();

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = JSON.parse(text) as { orderId: string; status: string };
    expect(body.status).toBe('pending_payment');
    expect(body.orderId).toMatch(/^CT-[A-HJ-NP-Z2-9]{8}$/);
    expect(body.orderId).not.toBe('CT-ABCD2345');
    expect(Object.keys(body).sort()).toEqual(['orderId', 'status']);
    expect(text).not.toContain(EMAIL);
    expect(createOrder).not.toHaveBeenCalled();
    expect(getGearByIds).not.toHaveBeenCalled();
    expect(getSettings).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('does not check prices or items for a bot', async () => {
    mockCatalog([]);

    const response = await send({ ...validBody(), expectedTotalCents: 1, website: 'x' });

    expect(response.status).toBe(201);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('still counts the bot against the rate limit', async () => {
    await send({ ...validBody(), website: 'x' });
    expect(consumeRateLimit).toHaveBeenCalledTimes(1);
  });

  it('still rejects a bot body that fails validation', async () => {
    const response = await send({ ...validBody(), payment: 'cash', website: 'x' });
    expect(response.status).toBe(422);
  });

  it.each(['', '   '])('treats a blank website field (%j) as a real order', async (website) => {
    mockCatalog();

    const response = await send({ ...validBody(), website });

    expect(response.status).toBe(201);
    expect(createOrder).toHaveBeenCalledTimes(1);
  });

  it('never passes the website field on to createOrder', async () => {
    mockCatalog();

    await send({ ...validBody(), website: '' });

    expect(vi.mocked(createOrder).mock.calls[0][0]).not.toHaveProperty('website');
  });

  it('rejects an oversized website value', async () => {
    const response = await send({ ...validBody(), website: 'x'.repeat(501) });
    expect(response.status).toBe(422);
  });
});

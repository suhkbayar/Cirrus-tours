import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@cirrus/db', () => {
  class ReviewInputError extends Error {
    readonly code = 'REVIEW_INVALID';
    constructor(readonly fields: Record<string, string>) {
      super('Review input is invalid.');
    }
  }
  return {
    pingDb: vi.fn(),
    createReview: vi.fn(),
    listApprovedReviews: vi.fn(),
    consumeRateLimit: vi.fn(),
    deleteExpiredRateLimits: vi.fn(),
    // Same contract as the real one: a base64url JSON cursor with a date and a uuid, else undefined.
    parseReviewCursor: (cursor: string) => {
      try {
        const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { createdAt?: unknown; id?: unknown };
        return typeof parsed.createdAt === 'string' && typeof parsed.id === 'string' ? parsed : undefined;
      } catch {
        return undefined;
      }
    },
    ReviewInputError,
  };
});

import { consumeRateLimit, createReview, listApprovedReviews, ReviewInputError } from '@cirrus/db';
import { GET, POST } from '../app.js';

type ErrorBody = { error: { code: string; message: string; fields?: Record<string, string> } };

const EMAIL = 'private.reviewer@example.com';
const TEXT = 'A wonderful trip with great guides and food.';

type Body = Record<string, unknown>;

function validBody(): Body {
  return {
    tourSlug: 'gobi-desert-odyssey',
    name: 'Anna Traveller',
    countryCode: 'DE',
    rating: 5,
    text: TEXT,
    tripMonth: '2026-06',
    email: EMAIL,
  };
}

function send(body: unknown, init: { contentType?: string } = {}) {
  return POST(
    new Request('http://localhost/api/reviews', {
      method: 'POST',
      headers: { 'content-type': init.contentType ?? 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

async function errorOf(response: Response) {
  return ((await response.json()) as ErrorBody).error;
}

function mockCreate() {
  vi.mocked(createReview).mockResolvedValue({ id: 'r1' } as Awaited<ReturnType<typeof createReview>>);
}

function cursorOf(value: { createdAt: string; id: string }) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

beforeEach(() => {
  // Under the limit by default. The rate-limit tests below override this.
  vi.mocked(consumeRateLimit).mockResolvedValue({ count: 1, retryAfterSeconds: 3600 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.mocked(consumeRateLimit).mockReset();
  vi.mocked(createReview).mockReset();
  vi.mocked(listApprovedReviews).mockReset();
});

describe('POST /api/reviews: success', () => {
  it('stores the review and returns only the pending status', async () => {
    mockCreate();

    const response = await send(validBody());
    const text = await response.text();

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(text)).toEqual({ status: 'pending' });
    expect(text).not.toContain(EMAIL);
    expect(createReview).toHaveBeenCalledWith({
      tourSlug: 'gobi-desert-odyssey',
      name: 'Anna Traveller',
      countryCode: 'DE',
      rating: 5,
      text: TEXT,
      tripMonth: '2026-06',
      email: EMAIL,
    });
  });

  it('accepts a general review with only the required fields', async () => {
    mockCreate();

    const response = await send({ name: 'Anna', rating: 4, text: TEXT });

    expect(response.status).toBe(201);
    expect(vi.mocked(createReview).mock.calls[0][0]).toEqual({ name: 'Anna', rating: 4, text: TEXT });
  });

  it('trims text, upper-cases the country and turns empty optional fields into missing ones', async () => {
    mockCreate();

    const response = await send({
      ...validBody(),
      tourSlug: '  ',
      name: '  Anna  ',
      countryCode: ' de ',
      text: `  ${TEXT}  `,
      tripMonth: '',
      email: '',
    });

    expect(response.status).toBe(201);
    expect(vi.mocked(createReview).mock.calls[0][0]).toEqual({ name: 'Anna', countryCode: 'DE', rating: 5, text: TEXT });
  });

  it('strips unknown keys such as a status', async () => {
    mockCreate();

    const response = await send({ ...validBody(), status: 'approved', moderatedBy: 'me' });

    expect(response.status).toBe(201);
    const arg = vi.mocked(createReview).mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(arg).not.toHaveProperty('status');
    expect(arg).not.toHaveProperty('moderatedBy');
  });
});

describe('POST /api/reviews: validation', () => {
  const cases: Array<[string, Body, string]> = [
    ['a missing name', { ...validBody(), name: undefined }, 'name'],
    ['a blank name', { ...validBody(), name: '   ' }, 'name'],
    ['a name over 80 characters', { ...validBody(), name: 'a'.repeat(81) }, 'name'],
    ['a rating of 0', { ...validBody(), rating: 0 }, 'rating'],
    ['a rating of 6', { ...validBody(), rating: 6 }, 'rating'],
    ['a fractional rating', { ...validBody(), rating: 4.5 }, 'rating'],
    ['a rating sent as text', { ...validBody(), rating: '5' }, 'rating'],
    ['text under 20 characters', { ...validBody(), text: 'Too short.' }, 'text'],
    ['text of only spaces', { ...validBody(), text: ' '.repeat(40) }, 'text'],
    ['text over 2000 characters', { ...validBody(), text: 'a'.repeat(2001) }, 'text'],
    ['a 3-letter country code', { ...validBody(), countryCode: 'DEU' }, 'countryCode'],
    ['a numeric country code', { ...validBody(), countryCode: '12' }, 'countryCode'],
    ['a month in the wrong format', { ...validBody(), tripMonth: '06/2026' }, 'tripMonth'],
    ['month 13', { ...validBody(), tripMonth: '2026-13' }, 'tripMonth'],
    ['month 00', { ...validBody(), tripMonth: '2026-00' }, 'tripMonth'],
    ['a trip in the future', { ...validBody(), tripMonth: '2999-01' }, 'tripMonth'],
    ['a bad email', { ...validBody(), email: 'not-an-email' }, 'email'],
    ['an email over 254 characters', { ...validBody(), email: `${'a'.repeat(250)}@example.com` }, 'email'],
    ['a tour slug over 100 characters', { ...validBody(), tourSlug: 'a'.repeat(101) }, 'tourSlug'],
  ];

  it.each(cases)('rejects %s with 422 and the field name', async (_label, body, field) => {
    const response = await send(body);

    expect(response.status).toBe(422);
    const error = await errorOf(response);
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(error.fields ?? {})).toContain(field);
    expect(createReview).not.toHaveBeenCalled();
  });

  it('accepts 20 and 2000 characters of text, and a rating of 1', async () => {
    mockCreate();

    expect((await send({ ...validBody(), text: 'a'.repeat(20), rating: 1 })).status).toBe(201);
    expect((await send({ ...validBody(), text: 'a'.repeat(2000) })).status).toBe(201);
  });

  it('accepts the current month in Ulaanbaatar and rejects the next one', async () => {
    mockCreate();
    // 2026-12-31 20:00 UTC is already 2027-01-01 04:00 in Ulaanbaatar (UTC+8).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T20:00:00Z'));

    expect((await send({ ...validBody(), tripMonth: '2027-01' })).status).toBe(201);
    expect((await send({ ...validBody(), tripMonth: '2027-02' })).status).toBe(422);
  });

  it('rejects a body that is not JSON with 415', async () => {
    const response = await send('x', { contentType: 'text/plain' });

    expect(response.status).toBe(415);
  });

  it('turns a ReviewInputError into 422 REVIEW_INVALID with its fields', async () => {
    vi.mocked(createReview).mockRejectedValue(new ReviewInputError({ tourSlug: 'This tour is not available.' }));

    const response = await send(validBody());

    expect(response.status).toBe(422);
    const error = await errorOf(response);
    expect(error.code).toBe('REVIEW_INVALID');
    expect(error.fields).toEqual({ tourSlug: 'This tour is not available.' });
  });

  it('answers an unexpected database error with a generic 500', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(createReview).mockRejectedValue(new Error('connection refused to db.internal'));

    const response = await send(validBody());
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(text).not.toContain('db.internal');
  });
});

describe('GET /api/reviews', () => {
  const review = {
    id: '6f1c2a54-3b0e-4d57-9a53-0d1f1f0b7c11',
    tourSlug: 'gobi-desert-odyssey',
    tourName: 'Gobi Desert Odyssey',
    name: 'Anna',
    countryCode: 'DE',
    rating: 5,
    text: TEXT,
    tripMonth: '2026-06',
    createdAt: '2026-07-01T10:00:00.000Z',
  };

  function get(query = '') {
    return GET(new Request(`http://localhost/api/reviews${query}`));
  }

  it('returns the list with the catalog cache header', async () => {
    vi.mocked(listApprovedReviews).mockResolvedValue({ reviews: [review], nextCursor: null });

    const response = await get();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=86400');
    expect(await response.json()).toEqual({ reviews: [review], nextCursor: null });
    expect(listApprovedReviews).toHaveBeenCalledWith({ tourSlug: undefined, cursor: undefined });
  });

  it('passes the tour slug and cursor to the database layer', async () => {
    vi.mocked(listApprovedReviews).mockResolvedValue({ reviews: [], nextCursor: null });
    const cursor = cursorOf({ createdAt: '2026-07-01 10:00:00+00', id: review.id });

    const response = await get(`?tour=gobi-desert-odyssey&cursor=${cursor}`);

    expect(response.status).toBe(200);
    expect(listApprovedReviews).toHaveBeenCalledWith({ tourSlug: 'gobi-desert-odyssey', cursor });
  });

  it('strips email, status and other extra fields even if the database layer returns them', async () => {
    vi.mocked(listApprovedReviews).mockResolvedValue({
      reviews: [{ ...review, email: EMAIL, status: 'approved', moderatedBy: 'staff' } as typeof review],
      nextCursor: 'next',
    });

    const response = await get();
    const text = await response.text();

    expect(text).not.toContain(EMAIL);
    expect(text).not.toContain('status');
    expect(text).not.toContain('moderatedBy');
    expect(JSON.parse(text)).toEqual({ reviews: [review], nextCursor: 'next' });
  });

  it('rejects a malformed cursor with 422', async () => {
    const response = await get('?cursor=not-a-cursor');

    expect(response.status).toBe(422);
    const error = await errorOf(response);
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(error.fields ?? {})).toContain('cursor');
    expect(listApprovedReviews).not.toHaveBeenCalled();
  });

  it('rejects a repeated tour parameter with 422', async () => {
    const response = await get('?tour=a&tour=b');

    expect(response.status).toBe(422);
    expect(listApprovedReviews).not.toHaveBeenCalled();
  });

  it('does not accept a limit from the browser', async () => {
    vi.mocked(listApprovedReviews).mockResolvedValue({ reviews: [], nextCursor: null });

    await get('?limit=500');

    expect(listApprovedReviews).toHaveBeenCalledWith({ tourSlug: undefined, cursor: undefined });
  });

  it('is not rate limited', async () => {
    vi.mocked(listApprovedReviews).mockResolvedValue({ reviews: [], nextCursor: null });

    await get();

    expect(consumeRateLimit).not.toHaveBeenCalled();
  });
});

/** Like `send`, but from a given client address. */
function sendFrom(ip: string, body: unknown) {
  return POST(
    new Request('http://localhost/api/reviews', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  );
}

describe('POST /api/reviews: rate limit', () => {
  it('counts under the reviews bucket for an hour, with a hashed key that holds no raw address', async () => {
    vi.stubEnv('RATE_LIMIT_SALT', 'test-salt');
    mockCreate();

    await sendFrom('198.51.100.23, 10.0.0.1', validBody());

    expect(consumeRateLimit).toHaveBeenCalledTimes(1);
    const arg = vi.mocked(consumeRateLimit).mock.calls[0][0];
    expect(arg.windowSeconds).toBe(3600);
    expect(arg.key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(arg)).not.toContain('198.51.100.23');
  });

  it('returns 429 RATE_LIMITED with Retry-After when over the limit, and stores nothing', async () => {
    mockCreate();
    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 4, retryAfterSeconds: 1800 });

    const response = await sendFrom('198.51.100.23', validBody());
    const error = await errorOf(response);

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('1800');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(error.code).toBe('RATE_LIMITED');
    expect(createReview).not.toHaveBeenCalled();
  });

  it('lets three reviews from one address through and refuses the fourth', async () => {
    mockCreate();
    const counts = new Map<string, number>();
    vi.mocked(consumeRateLimit).mockImplementation(async ({ key }) => {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { count, retryAfterSeconds: 3600 };
    });

    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await sendFrom('198.51.100.23', validBody())).status);

    expect(statuses).toEqual([201, 201, 201, 429]);
    expect(createReview).toHaveBeenCalledTimes(3);
  });

  it('counts a request with an invalid body, because the limiter runs before validation', async () => {
    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 4, retryAfterSeconds: 60 });
    expect((await sendFrom('198.51.100.23', { not: 'a review' })).status).toBe(429);

    vi.mocked(consumeRateLimit).mockResolvedValue({ count: 1, retryAfterSeconds: 60 });
    expect((await sendFrom('198.51.100.23', { not: 'a review' })).status).toBe(422);
    expect(consumeRateLimit).toHaveBeenCalledTimes(2);
  });
});

describe('POST /api/reviews: honeypot', () => {
  it('answers a filled website field with a normal 201 and stores nothing', async () => {
    mockCreate();

    const response = await send({ ...validBody(), website: 'https://spam.example' });
    const text = await response.text();

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(text)).toEqual({ status: 'pending' });
    expect(text).not.toContain(EMAIL);
    expect(createReview).not.toHaveBeenCalled();
  });

  it('still counts the bot against the rate limit', async () => {
    await send({ ...validBody(), website: 'x' });
    expect(consumeRateLimit).toHaveBeenCalledTimes(1);
  });

  it('still rejects a bot body that fails validation', async () => {
    const response = await send({ ...validBody(), rating: 9, website: 'x' });
    expect(response.status).toBe(422);
  });

  it.each(['', '   '])('treats a blank website field (%j) as a real review', async (website) => {
    mockCreate();

    const response = await send({ ...validBody(), website });

    expect(response.status).toBe(201);
    expect(createReview).toHaveBeenCalledTimes(1);
  });

  it('never passes the website field on to createReview', async () => {
    mockCreate();

    await send({ ...validBody(), website: '' });

    expect(vi.mocked(createReview).mock.calls[0][0]).not.toHaveProperty('website');
  });

  it('rejects an oversized website value', async () => {
    const response = await send({ ...validBody(), website: 'x'.repeat(501) });
    expect(response.status).toBe(422);
  });
});

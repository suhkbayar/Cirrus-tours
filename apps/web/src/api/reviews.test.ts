import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { createReview, listReviews, type ReviewRequest } from './reviews';

const request: ReviewRequest = {
  tourSlug: 'gobi-desert-odyssey',
  name: 'Ana',
  countryCode: 'MN',
  rating: 5,
  text: 'A thoughtful and beautifully paced journey.',
  tripMonth: '2026-08',
  email: 'ana@example.com',
};

const review = {
  id: 'review-1',
  tourSlug: 'gobi-desert-odyssey',
  tourName: 'Gobi Desert Odyssey',
  name: 'Ana',
  countryCode: 'MN',
  rating: 5,
  text: 'A thoughtful and beautifully paced journey.',
  tripMonth: '2026-08',
  createdAt: '2026-08-20T10:00:00.000Z',
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function caught(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error('Expected the reviews request to throw');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('listReviews', () => {
  it('GETs the unfiltered reviews URL when no options are provided', async () => {
    const fetchMock = stubFetch(jsonResponse({ reviews: [], nextCursor: null }));

    await listReviews();

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/reviews');
    expect(fetchMock.mock.calls[0]?.[1].method).toBe('GET');
  });

  it.each([
    [{ tour: 'gobi-desert-odyssey' }, '/api/reviews?tour=gobi-desert-odyssey'],
    [{ cursor: 'page=1 & more' }, '/api/reviews?cursor=page%3D1+%26+more'],
    [
      { tour: 'gobi-desert-odyssey', cursor: 'page=1 & more' },
      '/api/reviews?tour=gobi-desert-odyssey&cursor=page%3D1+%26+more',
    ],
  ])('builds the filtered URL from %j', async (options, expectedUrl) => {
    const fetchMock = stubFetch(jsonResponse({ reviews: [review], nextCursor: 'next page/2' }));

    await listReviews(options);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(expectedUrl);
  });

  it('leaves empty query values out', async () => {
    const fetchMock = stubFetch(jsonResponse({ reviews: [], nextCursor: null }));

    await listReviews({ tour: '', cursor: '' });

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/reviews');
  });

  it('rejects a malformed list body', async () => {
    stubFetch(jsonResponse({ reviews: [{ id: 'missing-fields' }], nextCursor: null }));
    expect(await caught(listReviews())).toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});

describe('createReview', () => {
  it('POSTs the request and returns the pending confirmation', async () => {
    const fetchMock = stubFetch(jsonResponse({ status: 'pending' }, 201));

    await expect(createReview(request)).resolves.toEqual({ status: 'pending' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/reviews');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(request);
  });

  it('keeps REVIEW_INVALID field errors from a 422', async () => {
    stubFetch(jsonResponse({
      error: { code: 'REVIEW_INVALID', message: 'Please check the highlighted fields.', fields: { text: 'Use at least 20 characters.' } },
    }, 422));

    expect(await caught(createReview(request))).toMatchObject({
      status: 422,
      code: 'REVIEW_INVALID',
      fields: { text: 'Use at least 20 characters.' },
    });
  });

  it('rejects a malformed confirmation body', async () => {
    stubFetch(jsonResponse({ status: 'approved' }, 201));
    expect(await caught(createReview(request))).toMatchObject({ status: 201, code: 'INVALID_RESPONSE' });
  });

  it('reports a network failure as NETWORK_ERROR', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    expect(await caught(createReview(request))).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});

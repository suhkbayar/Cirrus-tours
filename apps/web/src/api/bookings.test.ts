import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBooking, type BookingRequest } from './bookings';
import { ApiError } from './client';

const request: BookingRequest = {
  direction: 'inbound',
  tourSlug: 'gobi-desert-odyssey',
  departureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  dateFrom: '2030-06-01',
  dateTo: '2030-06-08',
  datesFlexible: false,
  adults: 2,
  children: 1,
  interests: ['Hiking'],
  dietary: ['None'],
  notes: 'A quiet room, please.',
  gift: false,
  contact: { name: 'Ana', email: 'ana@example.com' },
  preferredChannel: 'email',
  gear: [{ id: 'rain-jacket', quantity: 2 }],
};

const jsonResponse = (body: unknown, status: number) =>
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
  throw new Error('Expected createBooking to throw');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createBooking', () => {
  it('POSTs the request as JSON to /api/bookings', async () => {
    const fetchMock = stubFetch(jsonResponse({ reference: 'BK-ABC23456', status: 'new' }, 201));

    await createBooking(request);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/bookings');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(request);
  });

  it('returns the confirmation on a 201', async () => {
    stubFetch(jsonResponse({ reference: 'BK-ABC23456', status: 'new' }, 201));
    await expect(createBooking(request)).resolves.toEqual({ reference: 'BK-ABC23456', status: 'new' });
  });

  it.each(['VALIDATION_FAILED', 'BOOKING_INVALID'])('keeps %s field errors from the API', async (code) => {
    stubFetch(jsonResponse({ error: { code, message: 'Check the form.', fields: { 'contact.phone': 'Add a phone number.' } } }, 422));

    expect(await caught(createBooking(request))).toMatchObject({
      status: 422,
      code,
      message: 'Check the form.',
      fields: { 'contact.phone': 'Add a phone number.' },
    });
  });

  it('throws an ApiError with status 0 when offline', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    expect(await caught(createBooking(request))).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it.each([
    ['a 200 instead of 201', jsonResponse({ reference: 'BK-ABC23456', status: 'new' }, 200)],
    ['a missing reference', jsonResponse({ status: 'new' }, 201)],
    ['an empty reference', jsonResponse({ reference: '', status: 'new' }, 201)],
    ['a whitespace reference', jsonResponse({ reference: '   ', status: 'new' }, 201)],
    ['an unknown status', jsonResponse({ reference: 'BK-ABC23456', status: 'confirmed' }, 201)],
    ['a null body', jsonResponse(null, 201)],
  ])('rejects %s as INVALID_RESPONSE', async (_label, response) => {
    stubFetch(response);
    expect(await caught(createBooking(request))).toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});

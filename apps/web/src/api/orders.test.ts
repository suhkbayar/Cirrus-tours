import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { placeOrder, type OrderRequest } from './orders';

const request: OrderRequest = {
  items: [{ id: 'poncho', quantity: 2 }],
  contact: { name: 'Ana', email: 'ana@example.com', phone: '+976 9900 0000' },
  delivery: { method: 'pickup' },
  payment: 'card',
  notes: '',
  expectedTotalCents: 3000,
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
  throw new Error('Expected placeOrder to throw');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('placeOrder', () => {
  it('POSTs the request as JSON to /api/orders', async () => {
    const fetchMock = stubFetch(jsonResponse({ orderId: 'CT-ABC', status: 'pending_payment' }, 201));
    await placeOrder(request);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/orders');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(request);
  });

  it('returns the confirmation on a 201', async () => {
    stubFetch(jsonResponse({ orderId: 'CT-ABC', status: 'pending_payment' }, 201));
    await expect(placeOrder(request)).resolves.toEqual({ orderId: 'CT-ABC', status: 'pending_payment' });
  });

  it('does not wait on a timer (the old stub delayed 900 ms)', async () => {
    vi.useFakeTimers();
    stubFetch(jsonResponse({ orderId: 'CT-ABC', status: 'pending_payment' }, 201));
    await expect(placeOrder(request)).resolves.toMatchObject({ orderId: 'CT-ABC' });
  });

  it('throws an ApiError with status, code, message and fields on 422', async () => {
    stubFetch(jsonResponse({ error: { code: 'VALIDATION_FAILED', message: 'Invalid.', fields: { 'contact.phone': 'Too short.' } } }, 422));
    expect(await caught(placeOrder(request))).toMatchObject({
      status: 422,
      code: 'VALIDATION_FAILED',
      message: 'Invalid.',
      fields: { 'contact.phone': 'Too short.' },
    });
  });

  it('throws an ApiError on 409 PRICE_CHANGED', async () => {
    stubFetch(jsonResponse({ error: { code: 'PRICE_CHANGED', message: 'Some prices have changed. Please review your cart.' } }, 409));
    expect(await caught(placeOrder(request))).toMatchObject({ status: 409, code: 'PRICE_CHANGED', fields: {} });
  });

  it('throws an ApiError with status 0 when offline', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    expect(await caught(placeOrder(request))).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it.each([
    ['a 200 instead of 201', jsonResponse({ orderId: 'CT-ABC', status: 'pending_payment' }, 200)],
    ['a missing orderId', jsonResponse({ status: 'pending_payment' }, 201)],
    ['an unknown status', jsonResponse({ orderId: 'CT-ABC', status: 'paid' }, 201)],
    ['a null body', jsonResponse(null, 201)],
  ])('rejects %s as INVALID_RESPONSE', async (_label, response) => {
    stubFetch(response);
    expect(await caught(placeOrder(request))).toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});

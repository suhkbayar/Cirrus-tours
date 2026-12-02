import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch } from './client';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(impl: (url: string, init: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(impl);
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
  throw new Error('Expected the call to throw');
}

afterEach(() => vi.unstubAllGlobals());

describe('apiFetch', () => {
  it('sends JSON and returns the parsed body of a 2xx answer', async () => {
    const fetchMock = stubFetch(async () => jsonResponse({ ok: true }, 201));
    await expect(apiFetch('/api/x', { method: 'POST', body: { a: 1 } })).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/x');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({ accept: 'application/json', 'content-type': 'application/json' });
  });

  it('defaults to GET and sends no body or content-type', async () => {
    const fetchMock = stubFetch(async () => jsonResponse({}));
    await apiFetch('/api/x');
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
    expect(init.headers).not.toHaveProperty('content-type');
  });

  it('turns the server error shape into an ApiError', async () => {
    stubFetch(async () =>
      jsonResponse({ error: { code: 'VALIDATION_FAILED', message: 'Check the form.', fields: { 'contact.email': 'Bad email.', skip: 3 } } }, 422),
    );
    const error = await caught(apiFetch('/api/x'));
    expect(error).toMatchObject({ status: 422, code: 'VALIDATION_FAILED', message: 'Check the form.', fields: { 'contact.email': 'Bad email.' } });
  });

  it('gives empty fields when the server sends none', async () => {
    stubFetch(async () => jsonResponse({ error: { code: 'PRICE_CHANGED', message: 'Prices changed.' } }, 409));
    expect((await caught(apiFetch('/api/x'))).fields).toEqual({});
  });

  it('maps a non-JSON error body, such as an HTML 502, to HTTP_ERROR', async () => {
    stubFetch(async () => new Response('<html>Bad gateway</html>', { status: 502, headers: { 'content-type': 'text/html' } }));
    expect(await caught(apiFetch('/api/x'))).toMatchObject({ status: 502, code: 'HTTP_ERROR', fields: {} });
  });

  it('maps a JSON error body of the wrong shape to HTTP_ERROR', async () => {
    stubFetch(async () => jsonResponse({ message: 'nope' }, 500));
    expect(await caught(apiFetch('/api/x'))).toMatchObject({ status: 500, code: 'HTTP_ERROR' });
  });

  it('maps a rejected fetch to NETWORK_ERROR with status 0', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await caught(apiFetch('/api/x'))).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('lets an abort through unchanged', async () => {
    stubFetch(async () => {
      throw new DOMException('Aborted', 'AbortError');
    });
    await expect(apiFetch('/api/x')).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('maps an unreadable success body to INVALID_RESPONSE', async () => {
    stubFetch(async () => new Response('not json', { status: 200 }));
    expect(await caught(apiFetch('/api/x'))).toMatchObject({ status: 200, code: 'INVALID_RESPONSE' });
  });

  it('rejects a success status other than expectStatus', async () => {
    stubFetch(async () => jsonResponse({ orderId: 'CT-1' }, 200));
    expect(await caught(apiFetch('/api/x', { expectStatus: 201 }))).toMatchObject({ status: 200, code: 'INVALID_RESPONSE' });
  });
});

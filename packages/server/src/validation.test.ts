import { describe, expect, it } from 'vitest';
import { HttpError } from './http.js';
import { readJson, readQuery } from './validation.js';
import { z } from './index.js';

const post = (body: string | null,headers: Record<string, string> = { 'content-type': 'application/json' }) =>
  new Request('http://localhost/api/x', { method: 'POST', body, headers });

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  guests: z.coerce.number().int().min(1).default(2),
});

async function failure(promise: Promise<unknown> | (() => unknown)): Promise<HttpError> {
  try {
    await (typeof promise === 'function' ? promise() : promise);
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError);
    return error as HttpError;
  }
  throw new Error('expected a rejection');
}

describe('readJson', () => {
  it('returns the parsed body, applying coercion and defaults', async () => {
    const data = await readJson(post(JSON.stringify({ name: 'Ada' })), schema);
    expect(data).toEqual({ name: 'Ada', guests: 2 });
    const coerced = await readJson(post(JSON.stringify({ name: 'Ada', guests: '4' })), schema);
    expect(coerced.guests).toBe(4);
  });

  it('accepts a charset parameter on the content type', async () => {
    const request = post(JSON.stringify({ name: 'Ada' }), { 'content-type': 'application/json; charset=utf-8' });
    expect(await readJson(request, schema)).toMatchObject({ name: 'Ada' });
  });

  it('throws 415 for a wrong content type', async () => {
    const error = await failure(readJson(post('{}', { 'content-type': 'text/plain' }), schema));
    expect(error.status).toBe(415);
    expect(error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('throws 415 for a missing content type', async () => {
    const error = await failure(readJson(post(null, {}), schema));
    expect(error.status).toBe(415);
  });

  it('throws 413 when Content-Length exceeds maxBytes', async () => {
    const request = post('{}', { 'content-type': 'application/json', 'content-length': '100000' });
    const error = await failure(readJson(request, schema));
    expect(error.status).toBe(413);
    expect(error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('throws 413 for a streamed body over maxBytes with no declared length', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(20_000));
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.close();
      },
    });
    const request = new Request('http://localhost/api/x', {
      method: 'POST',
      body: stream,
      headers: { 'content-type': 'application/json' },
      duplex: 'half',
    } as RequestInit);
    expect(request.headers.get('content-length')).toBeNull();
    const error = await failure(readJson(request, schema));
    expect(error.status).toBe(413);
  });

  it('honours a custom maxBytes', async () => {
    const body = JSON.stringify({ name: 'Ada Lovelace' });
    const error = await failure(readJson(post(body), schema, { maxBytes: 5 }));
    expect(error.status).toBe(413);
    expect(await readJson(post(body), schema, { maxBytes: 1000 })).toMatchObject({ name: 'Ada Lovelace' });
  });

  it('throws 400 INVALID_JSON when the body does not parse', async () => {
    const error = await failure(readJson(post('{not json'), schema));
    expect(error.status).toBe(400);
    expect(error.code).toBe('INVALID_JSON');
  });

  it('throws 400 INVALID_JSON for an empty body', async () => {
    const error = await failure(readJson(post(null), schema));
    expect(error.code).toBe('INVALID_JSON');
  });

  it('throws 422 VALIDATION_FAILED with dotted-path fields', async () => {
    const items = z.object({ items: z.array(z.object({ qty: z.number().min(1, 'Too few') })) });
    const error = await failure(readJson(post(JSON.stringify({ items: [{ qty: 1 }, { qty: 0 }] })), items));
    expect(error.status).toBe(422);
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.fields).toEqual({ 'items.1.qty': 'Too few' });
  });

  it('keeps only the first issue message per path', async () => {
    const strict = z.object({ email: z.string().min(10, 'Too short').email('Not an email') });
    const error = await failure(readJson(post(JSON.stringify({ email: 'a' })), strict));
    expect(Object.keys(error.fields ?? {})).toEqual(['email']);
    expect(error.fields?.email).toBe('Too short');
  });

  it('uses the (root) key for a root-level error', async () => {
    const error = await failure(readJson(post(JSON.stringify('nope')), schema));
    expect(error.status).toBe(422);
    expect(Object.keys(error.fields ?? {})).toEqual(['(root)']);
  });
});

describe('readQuery', () => {
  const query = z.object({
    page: z.coerce.number().int().min(1).default(1),
    tag: z.union([z.string(), z.array(z.string())]).optional(),
  });

  it('parses the query string', () => {
    expect(readQuery(new URL('http://localhost/x?page=3&tag=a'), query)).toEqual({ page: 3, tag: 'a' });
  });

  it('applies defaults when keys are missing', () => {
    expect(readQuery(new URL('http://localhost/x'), query)).toEqual({ page: 1 });
  });

  it('turns a repeated key into an array', () => {
    expect(readQuery(new URL('http://localhost/x?tag=a&tag=b'), query).tag).toEqual(['a', 'b']);
  });

  it('throws 422 with fields when validation fails', async () => {
    const error = await failure(() => readQuery(new URL('http://localhost/x?page=0'), query));
    expect(error.status).toBe(422);
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(error.fields ?? {})).toEqual(['page']);
  });
});

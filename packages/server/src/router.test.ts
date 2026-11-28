import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorResponse, HttpError, json } from './http.js';
import { createRouter } from './router.js';

const req = (path: string, init?: RequestInit) => new Request(`http://localhost${path}`, init);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('matching', () => {
  it('matches exact paths', async () => {
    const router = createRouter().get('/api/ping', () => ({ ok: true }));
    const res = await router.handle(req('/api/ping'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('extracts and decodes :param segments', async () => {
    const router = createRouter().get('/api/orders/:code/items/:item', ({ params }) => params);
    const res = await router.handle(req('/api/orders/AB%2F12/items/caf%C3%A9'));
    expect(await res.json()).toEqual({ code: 'AB/12', item: 'café' });
  });

  it('treats a malformed escape in a param as no match', async () => {
    const router = createRouter().get('/api/orders/:code', () => ({ ok: true }));
    const res = await router.handle(req('/api/orders/%E0%A4%A'));
    expect(res.status).toBe(404);
  });

  it('ignores trailing slashes and the query string', async () => {
    const router = createRouter().get('/api/ping', ({ url }) => ({ q: url.searchParams.get('a') }));
    const res = await router.handle(req('/api/ping/?a=1'));
    expect(await res.json()).toEqual({ q: '1' });
  });

  it('routes every method helper', async () => {
    const router = createRouter()
      .get('/x', () => 'get')
      .post('/x', () => 'post')
      .put('/x', () => 'put')
      .patch('/x', () => 'patch')
      .delete('/x', () => 'delete');
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      const res = await router.handle(req('/x', { method }));
      expect(await res.json()).toBe(method.toLowerCase());
    }
  });
});

describe('handler results', () => {
  it('turns a returned value into 200 JSON', async () => {
    const router = createRouter().get('/a', () => ({ n: 1 }));
    const res = await router.handle(req('/a'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
  });

  it('passes a returned Response through', async () => {
    const router = createRouter().get('/a', () => new Response('hi', { status: 201 }));
    const res = await router.handle(req('/a'));
    expect(res.status).toBe(201);
    expect(await res.text()).toBe('hi');
  });

  it('turns undefined into 204', async () => {
    const router = createRouter().post('/a', () => undefined);
    const res = await router.handle(req('/a', { method: 'POST' }));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });

  it('awaits async handlers', async () => {
    const router = createRouter().get('/a', async () => ({ later: true }));
    expect(await (await router.handle(req('/a'))).json()).toEqual({ later: true });
  });
});

describe('404 and 405', () => {
  it('returns 404 NOT_FOUND for an unknown path', async () => {
    const router = createRouter().get('/a', () => 'x');
    const res = await router.handle(req('/nope'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });

  it('returns 405 with Allow listing every registered method for the path', async () => {
    const router = createRouter()
      .get('/a', () => 'x')
      .put('/a', () => 'x')
      .post('/b', () => 'x');
    const res = await router.handle(req('/a', { method: 'DELETE' }));
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET, PUT');
    expect(await res.json()).toMatchObject({ error: { code: 'METHOD_NOT_ALLOWED' } });
  });

  it('lists methods across different routes that match the same path', async () => {
    const router = createRouter()
      .get('/a/:id', () => 'x')
      .post('/a/new', () => 'x');
    const res = await router.handle(req('/a/new', { method: 'PUT' }));
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET, POST');
  });
});

describe('error mapping', () => {
  it('maps HttpError to exactly { error: { code, message, fields } }', async () => {
    const router = createRouter().post('/a', () => {
      throw new HttpError(422, 'VALIDATION_FAILED', 'Bad.', { email: 'Required' });
    });
    const res = await router.handle(req('/a', { method: 'POST' }));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: { code: 'VALIDATION_FAILED', message: 'Bad.', fields: { email: 'Required' } },
    });
  });

  it('omits fields when absent or empty', async () => {
    const router = createRouter()
      .get('/a', () => {
        throw new HttpError(409, 'CONFLICT', 'Taken.');
      })
      .get('/b', () => {
        throw new HttpError(409, 'CONFLICT', 'Taken.', {});
      });
    for (const path of ['/a', '/b']) {
      const body = await (await router.handle(req(path))).json();
      expect(body).toEqual({ error: { code: 'CONFLICT', message: 'Taken.' } });
    }
  });

  it('turns a plain Error into a generic 500 without leaking the message', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const secret = new Error('db password is hunter2');
    const router = createRouter().post('/a', () => {
      throw secret;
    });
    const res = await router.handle(
      req('/a', { method: 'POST', body: JSON.stringify({ card: '4242' }), headers: { 'content-type': 'application/json' } }),
    );
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text).error.code).toBe('INTERNAL_ERROR');
    expect(text).not.toContain('hunter2');

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]).toContain(secret); // the Error object, so the stack is logged
    expect(JSON.stringify(spy.mock.calls[0].map(String))).not.toContain('4242');
  });

  it('does not log HttpErrors', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const router = createRouter().get('/a', () => {
      throw new HttpError(403, 'FORBIDDEN', 'No.');
    });
    await router.handle(req('/a'));
    expect(spy).not.toHaveBeenCalled();
  });

  it('turns an async rejection into a 500 too', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const router = createRouter().get('/a', async () => {
      throw new Error('boom');
    });
    expect((await router.handle(req('/a'))).status).toBe(500);
  });
});

describe('http helpers', () => {
  it('json sets the content type and keeps init', async () => {
    const res = json({ a: 1 }, { status: 201, headers: { 'x-test': '1' } });
    expect(res.status).toBe(201);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('x-test')).toBe('1');
    expect(await res.json()).toEqual({ a: 1 });
  });

  it('errorResponse sets cache-control: no-store and extra headers', () => {
    const res = errorResponse(new HttpError(429, 'RATE_LIMITED', 'Slow down.', undefined, { 'retry-after': '5' }));
    expect(res.status).toBe(429);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('retry-after')).toBe('5');
    expect(res.headers.get('content-type')).toContain('application/json');
  });
});

describe('middleware', () => {
  it('runs in registration order, before the handler', async () => {
    const order: string[] = [];
    const router = createRouter()
      .use('/api', () => void order.push('first'))
      .use('/api', () => void order.push('second'))
      .get('/api/a', () => {
        order.push('handler');
        return 'ok';
      });
    await router.handle(req('/api/a'));
    expect(order).toEqual(['first', 'second', 'handler']);
  });

  it('only runs under its prefix', async () => {
    const guard = vi.fn();
    const router = createRouter()
      .use('/api/admin', guard)
      .get('/api/public', () => 'ok')
      .get('/api/admin/x', () => 'ok');
    await router.handle(req('/api/public'));
    expect(guard).not.toHaveBeenCalled();
    await router.handle(req('/api/admin/x'));
    await router.handle(req('/api/admin'));
    expect(guard).toHaveBeenCalledTimes(2);
  });

  it('does not match a sibling path that merely starts with the prefix', async () => {
    const guard = vi.fn();
    const router = createRouter().use('/api', guard).get('/apix', () => 'ok');
    const res = await router.handle(req('/apix'));
    expect(res.status).toBe(200);
    expect(guard).not.toHaveBeenCalled();
  });

  it('accepts a prefix with a trailing slash', async () => {
    const guard = vi.fn();
    const router = createRouter().use('/api/', guard).get('/api/a', () => 'ok');
    await router.handle(req('/api/a'));
    expect(guard).toHaveBeenCalledTimes(1);
  });

  it('stops the request when a guard throws an HttpError', async () => {
    const handler = vi.fn(() => 'ok');
    const router = createRouter()
      .use('/api/admin', () => {
        throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in.');
      })
      .get('/api/admin/x', handler);
    const res = await router.handle(req('/api/admin/x'));
    expect(res.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it('stops the request when a guard returns a Response', async () => {
    const handler = vi.fn(() => 'ok');
    const router = createRouter()
      .use('/api', () => new Response('nope', { status: 418 }))
      .get('/api/a', handler);
    const res = await router.handle(req('/api/a'));
    expect(res.status).toBe(418);
    expect(handler).not.toHaveBeenCalled();
  });

  it('does not run later guards after one stops the request', async () => {
    const second = vi.fn();
    const router = createRouter()
      .use('/api', () => {
        throw new HttpError(403, 'FORBIDDEN', 'No.');
      })
      .use('/api', second);
    await router.handle(req('/api/a'));
    expect(second).not.toHaveBeenCalled();
  });

  it('runs a guard on unknown paths, so they return the guard error instead of 404', async () => {
    const router = createRouter().use('/api/admin', () => {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in.');
    });
    const res = await router.handle(req('/api/admin/does-not-exist'));
    expect(res.status).toBe(401);
  });

  it('shares locals between guards and the handler', async () => {
    const router = createRouter()
      .use('/api', (ctx) => {
        ctx.locals.user = 'ada';
      })
      .get('/api/me', ({ locals }) => ({ user: locals.user }));
    expect(await (await router.handle(req('/api/me'))).json()).toEqual({ user: 'ada' });
  });

  it('supports async guards', async () => {
    const order: string[] = [];
    const router = createRouter()
      .use('/api', async () => {
        await new Promise((r) => setTimeout(r, 5));
        order.push('guard');
      })
      .get('/api/a', () => void order.push('handler'));
    await router.handle(req('/api/a'));
    expect(order).toEqual(['guard', 'handler']);
  });
});

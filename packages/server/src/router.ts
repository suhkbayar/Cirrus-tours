import { errorResponse, HttpError, json } from './http.js';

export const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type Method = (typeof methods)[number];

export type RouteContext = {
  request: Request;
  url: URL;
  /** Values of the `:name` segments in the matched path, URL-decoded. */
  params: Record<string, string>;
  /** Per-request values set by middleware, such as the signed-in user. */
  locals: Record<string, unknown>;
};

/** Returns a Response, or any JSON-serialisable value (sent as 200), or nothing (sent as 204). */
export type Handler = (context: RouteContext) => unknown;
/** Runs before the handlers under its prefix. Return a Response, or throw an HttpError, to stop the request. */
export type Middleware = (context: RouteContext) => void | Response | Promise<void | Response>;

type Route = { method: Method; segments: string[]; handler: Handler };

const split = (path: string) => path.split('/').filter(Boolean);

function match(segments: string[], pathSegments: string[]): Record<string, string> | undefined {
  if (segments.length !== pathSegments.length) return undefined;
  const params: Record<string, string> = {};
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    if (segment.startsWith(':')) {
      try {
        params[segment.slice(1)] = decodeURIComponent(pathSegments[i]);
      } catch {
        return undefined; // malformed escape such as "%E0%A4%A"
      }
    } else if (segment !== pathSegments[i]) {
      return undefined;
    }
  }
  return params;
}

function underPrefix(pathname: string, prefix: string) {
  const base = prefix.replace(/\/+$/, '');
  return pathname === base || pathname.startsWith(base + '/');
}

export function createRouter() {
  const routes: Route[] = [];
  const middleware: { prefix: string; run: Middleware }[] = [];

  const add = (method: Method) => (path: string, handler: Handler) => {
    routes.push({ method, segments: split(path), handler });
    return router;
  };

  async function dispatch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const context: RouteContext = { request, url, params: {}, locals: {} };

    // Guards run before route lookup, so an unauthenticated caller can't probe which paths exist.
    for (const { prefix, run } of middleware) {
      if (!underPrefix(url.pathname, prefix)) continue;
      const result = await run(context);
      if (result instanceof Response) return result;
    }

    const pathSegments = split(url.pathname);
    const allowed = new Set<Method>();
    for (const route of routes) {
      const params = match(route.segments, pathSegments);
      if (!params) continue;
      if (route.method !== request.method.toUpperCase()) {
        allowed.add(route.method);
        continue;
      }
      context.params = params;
      const result = await route.handler(context);
      if (result instanceof Response) return result;
      if (result === undefined) return new Response(null, { status: 204 });
      return json(result);
    }

    if (allowed.size > 0) {
      throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'This method is not allowed here.', undefined, {
        allow: [...allowed].join(', '),
      });
    }
    throw new HttpError(404, 'NOT_FOUND', 'Not found.');
  }

  const router = {
    get: add('GET'),
    post: add('POST'),
    put: add('PUT'),
    patch: add('PATCH'),
    delete: add('DELETE'),
    use(prefix: string, run: Middleware) {
      middleware.push({ prefix, run });
      return router;
    },
    async handle(request: Request): Promise<Response> {
      try {
        return await dispatch(request);
      } catch (error) {
        if (error instanceof HttpError) return errorResponse(error);
        // Log the error but never the request body: it can hold customer details.
        console.error(`[api] ${request.method} ${new URL(request.url).pathname} failed`, error);
        return errorResponse(new HttpError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again.'));
      }
    },
  };
  return router;
}

export type Router = ReturnType<typeof createRouter>;

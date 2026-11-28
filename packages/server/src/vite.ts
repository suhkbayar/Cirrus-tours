import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { loadEnv, type Plugin, type ViteDevServer } from 'vite';

export type ApiDevPluginOptions = {
  /** The API entry, relative to the Vite root. It exports one function per HTTP method. */
  entry?: string;
  /** Requests under this path go to the API instead of the SPA. */
  prefix?: string;
};

type ApiModule = Partial<Record<string, (request: Request) => Response | Promise<Response>>>;

function toRequest(req: IncomingMessage): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) headers.append(key, item);
  }
  const method = (req.method ?? 'GET').toUpperCase();
  const url = new URL(req.originalUrl ?? req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const hasBody = method !== 'GET' && method !== 'HEAD';
  return new Request(url, {
    method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as unknown as ReadableStream<Uint8Array>) : undefined,
    duplex: 'half',
  } as RequestInit);
}

async function sendResponse(res: ServerResponse, response: Response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (key !== 'set-cookie') res.setHeader(key, value);
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) res.setHeader('set-cookie', cookies);
  if (!response.body) {
    res.end();
    return;
  }
  await new Promise<void>((resolve, reject) => {
    Readable.fromWeb(response.body as unknown as NodeReadableStream).pipe(res).on('finish', resolve).on('error', reject);
  });
}

/** Gives the API's server code the same variables Vercel would: every key from the app's .env files, not only VITE_*. */
function loadServerEnv(server: ViteDevServer) {
  const { envDir, mode, root } = server.config;
  if (envDir === false) return;
  const env = loadEnv(mode, envDir ?? root, '');
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

declare module 'node:http' {
  interface IncomingMessage {
    /** Set by connect when a middleware is mounted on a path. */
    originalUrl?: string;
  }
}

/**
 * Serves `/api/*` from the app's Vercel Function entry during `vite` dev, so the frontend and the API run on one
 * port without the Vercel CLI. The entry is loaded through Vite's SSR loader, so edits apply on the next request.
 */
export function apiDevPlugin({ entry = 'api/index.ts', prefix = '/api' }: ApiDevPluginOptions = {}): Plugin {
  let envLoaded = false;
  return {
    name: 'cirrus:api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '/').split('?')[0];
        if (pathname !== prefix && !pathname.startsWith(prefix + '/')) return next();
        try {
          if (!envLoaded) {
            loadServerEnv(server);
            envLoaded = true;
          }
          const mod = (await server.ssrLoadModule(path.resolve(server.config.root, entry))) as ApiModule;
          const method = (req.method ?? 'GET').toUpperCase();
          const handler = mod[method];
          if (typeof handler !== 'function') {
            res.statusCode = 405;
            res.setHeader('content-type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: { code: 'METHOD_NOT_ALLOWED', message: 'This method is not allowed here.' } }));
            return;
          }
          await sendResponse(res, await handler(toRequest(req)));
        } catch (error) {
          if (error instanceof Error) server.ssrFixStacktrace(error);
          next(error);
        }
      });
    },
  };
}

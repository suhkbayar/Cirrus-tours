import { DELETE, GET, PATCH, POST } from '../index.js';
import { deleteRateLimitFor, uniqueIp } from './db.js';

const origin = 'http://localhost:5174';

const handlers = { GET, POST, PATCH, DELETE };

type CallOptions = { cookie?: string; body?: unknown; ip?: string };

/** Every client address a test used, so cleanup can remove exactly the rate-limit rows it caused. */
const usedIps = new Set<string>();

export async function cleanupRateLimits(): Promise<void> {
  for (const ip of usedIps) await deleteRateLimitFor(ip);
  usedIps.clear();
}

/** Sends a request through the real API entry (guards and all), as the browser would. */
export function call(method: keyof typeof handlers, path: string, { cookie, body, ip }: CallOptions = {}): Promise<Response> {
  const address = ip ?? uniqueIp();
  usedIps.add(address);
  const headers: Record<string, string> = { origin, 'x-forwarded-for': address };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return Promise.resolve(
    handlers[method](
      new Request(`${origin}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    ),
  );
}

/** Turns a response's Set-Cookie headers into a Cookie request header. */
export function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ');
}

/** Signs in through /api/auth/sign-in/email and returns the session cookie. */
export async function signIn(email: string, password: string, ip?: string): Promise<string> {
  const response = await call('POST', '/api/auth/sign-in/email', { body: { email, password }, ip });
  if (response.status !== 200) throw new Error(`sign-in failed with status ${response.status}`);
  return cookieFrom(response);
}

export async function errorCode(response: Response): Promise<string | undefined> {
  const body = (await response.json()) as { error?: { code?: string } };
  return body.error?.code;
}

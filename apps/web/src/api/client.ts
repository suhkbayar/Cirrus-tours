/**
 * Shared browser-side API helper (orders now; bookings and reviews reuse it).
 * It does not import `@cirrus/server`, so no server code ends up in the browser bundle.
 * Error bodies from the API look like `{ error: { code, message, fields? } }`.
 */

/** A failed API call. `status` is 0 when the request never got an answer (offline, DNS, CORS). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** Field-level messages keyed by dotted path, such as `contact.email` or `items.0`. Empty when none. */
  readonly fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export type ApiFetchOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  signal?: AbortSignal;
  /** When set, any other success status is an `INVALID_RESPONSE` error. */
  expectStatus?: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/** Builds an ApiError from a non-2xx response. Never throws, whatever the body looks like. */
function errorFromResponse(status: number, text: string): ApiError {
  const parsed = parseJson(text);
  const error = parsed.ok && isRecord(parsed.value) ? parsed.value.error : undefined;
  if (!isRecord(error)) return new ApiError(status, 'HTTP_ERROR', `The request failed (HTTP ${status}).`);

  const fields: Record<string, string> = {};
  if (isRecord(error.fields)) {
    for (const [path, message] of Object.entries(error.fields)) {
      if (typeof message === 'string') fields[path] = message;
    }
  }
  const code = typeof error.code === 'string' && error.code ? error.code : 'HTTP_ERROR';
  const message = typeof error.message === 'string' && error.message ? error.message : `The request failed (HTTP ${status}).`;
  return new ApiError(status, code, message, fields);
}

/**
 * Calls the API and returns the parsed JSON body of a 2xx answer. Everything else throws an `ApiError`:
 * - no answer at all: status 0, code `NETWORK_ERROR`
 * - non-2xx: the server's code, message and fields; a body that is not our error shape (an HTML 502 from the
 *   platform, say) gives code `HTTP_ERROR`
 * - 2xx with a body that is not JSON, or not the `expectStatus`: code `INVALID_RESPONSE`
 * The body is not validated against `T`: callers check the parts they rely on.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, expectStatus } = options;
  const headers: Record<string, string> = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
  } catch (error) {
    // An aborted request is the caller's doing: let it through unchanged.
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server.');
  }

  const text = await response.text().catch(() => '');
  if (!response.ok) throw errorFromResponse(response.status, text);

  const parsed = parseJson(text);
  if (!parsed.ok) throw new ApiError(response.status, 'INVALID_RESPONSE', 'The server sent an unreadable answer.');
  if (expectStatus !== undefined && response.status !== expectStatus) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', `The server answered with an unexpected status (${response.status}).`);
  }
  return parsed.value as T;
}

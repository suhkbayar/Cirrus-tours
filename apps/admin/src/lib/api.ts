/** An error response from the API, or from Better Auth, or a network failure (status 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type ErrorPayload = {
  // Our shape: { error: { code, message, fields? } }
  error?: { code?: string; message?: string; fields?: Record<string, string> };
  // Better Auth's shape: { code, message }
  code?: string;
  message?: string;
};

/** Calls the same-origin API with JSON in and out. Throws ApiError for any failure. */
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
      headers: options.body === undefined ? undefined : { 'content-type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection and try again.');
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const body = (payload ?? {}) as ErrorPayload;
    throw new ApiError(
      response.status,
      body.error?.code ?? body.code ?? 'REQUEST_FAILED',
      body.error?.message ?? body.message ?? 'Something went wrong.',
      body.error?.fields,
    );
  }
  return payload as T;
}

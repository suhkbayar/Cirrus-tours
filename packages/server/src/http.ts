type HeadersInit = ConstructorParameters<typeof Headers>[0];

/** An error a route can throw to send a specific status and error code to the client. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
    readonly headers?: HeadersInit,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export type ErrorBody = { error: { code: string; message: string; fields?: Record<string, string> } };

/** A JSON response. `init.headers` are added to the JSON content type. */
export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has('content-type')) headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { ...init, headers });
}

/** The error shape every API in this repo returns (see docs/planning/context.md). Errors are never cached. */
export function errorResponse(error: HttpError): Response {
  const body: ErrorBody = { error: { code: error.code, message: error.message } };
  if (error.fields && Object.keys(error.fields).length > 0) body.error.fields = error.fields;
  const headers = new Headers(error.headers);
  headers.set('cache-control', 'no-store');
  return json(body, { status: error.status, headers });
}

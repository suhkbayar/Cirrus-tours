import { waitUntil } from "@vercel/functions";

// Same symbol @vercel/functions reads. Its `waitUntil` silently does nothing
// outside Vercel, so we check for a request context ourselves.
const REQUEST_CONTEXT = Symbol.for("@vercel/request-context");

function hasVercelContext(): boolean {
  const holder = (globalThis as Record<symbol, unknown>)[REQUEST_CONTEXT] as
    | { get?: () => { waitUntil?: unknown } | undefined }
    | undefined;
  return typeof holder?.get?.()?.waitUntil === "function";
}

/**
 * Keeps background work (such as sending email) alive after the HTTP response.
 * On Vercel it uses `waitUntil`. Elsewhere it awaits the promise. A rejection
 * is swallowed in both cases, so callers who need the error must catch it
 * themselves before passing the promise in.
 */
export async function afterResponse(promise: Promise<unknown>): Promise<void> {
  const safe = Promise.resolve(promise).then(
    () => undefined,
    () => undefined,
  );
  if (hasVercelContext()) {
    try {
      waitUntil(safe);
      return;
    } catch {
      // fall through and await
    }
  }
  await safe;
}
